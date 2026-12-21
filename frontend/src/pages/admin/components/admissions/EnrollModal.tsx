import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GlassDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { campusAdmin } from "@/api/campus-admin-domain";
import type { DeskApplication, EnrollResult } from "@/types/campus-admin";
import { Field, NativeSelect, TextInput, inr, notify } from "../shared/kit";

/** Pick the batch, confirm, and the server creates the camp_student, the seat and the first invoice in one step. */
export function EnrollModal({ institutionId, application, open, onClose }: {
  institutionId: number; application: DeskApplication; open: boolean; onClose: () => void;
}) {
  const qc = useQueryClient();
  const [batchId, setBatchId] = React.useState("");
  const [admissionFee, setAdmissionFee] = React.useState("0");
  const [result, setResult] = React.useState<EnrollResult | null>(null);
  const batches = useQuery({ queryKey: ["desk-batches", institutionId], queryFn: () => campusAdmin.batches(institutionId), enabled: open });
  const open_ = (batches.data ?? []).filter((b) => b.status === "ACTIVE");
  const chosen = open_.find((b) => String(b.id) === batchId);
  const full = !!chosen && chosen.max_capacity > 0 && chosen.current_strength >= chosen.max_capacity;
  const enroll = useMutation({
    mutationFn: () => campusAdmin.enroll(institutionId, application.id, { batch_id: Number(batchId), admission_fee: Number(admissionFee) || 0 }),
    onSuccess: (r) => {
      setResult(r);
      notify.ok("Student enrolled");
      void qc.invalidateQueries({ queryKey: ["desk-applications", institutionId] });
      void qc.invalidateQueries({ queryKey: ["desk-application", institutionId, application.id] });
    },
    onError: notify.fail,
  });
  const close = () => { setResult(null); setBatchId(""); onClose(); };
  return (
    <GlassDialog
      open={open} onOpenChange={(o) => !o && close()} title={result ? "Enrolled" : `Enroll ${application.applicant_name}`}
      description={result ? undefined : "This creates the student sign-in, takes a seat in the batch and raises the first invoice. It happens all at once or not at all."}
      actions={result ? <Button onClick={close}>Done</Button> : <>
        <Button variant="outline" onClick={close}>Cancel</Button>
        <Button disabled={!batchId || full || enroll.isPending} onClick={() => enroll.mutate()}>{enroll.isPending ? "Enrolling…" : "Confirm enrollment"}</Button>
      </>}
    >
      {result ? (
        <div className="space-y-2 text-sm" data-testid="enroll-result">
          <p>Roll No <b className="tabular-nums">{result.roll_no}</b> in {result.batch.name} ({result.batch.current_strength}/{result.batch.max_capacity || "∞"} seats).</p>
          <p>Sign-in: <b>{result.email}</b></p>
          <p className="rounded-md bg-amber-50 p-2">One-time password: <code className="font-mono">{result.temporary_password}</code>. Hand it over now; it is not shown again.</p>
        </div>
      ) : (
        <div className="space-y-3">
          <Field label="Target batch" hint={chosen ? `${chosen.current_strength} / ${chosen.max_capacity || "no limit"} seats taken` : undefined}>
            <NativeSelect value={batchId} onChange={setBatchId} placeholder="Select a batch" options={open_.map((b) => ({ value: String(b.id), label: `${b.name} · ${b.academic_year}` }))} />
          </Field>
          {full ? <p className="text-sm text-red-700">This batch is full. Choose another or raise its capacity.</p> : null}
          <Field label="Admission fee" hint={`First-term tuition ${inr(application.tuition_amount)} comes from the offer.`}>
            <TextInput type="number" min={0} value={admissionFee} onChange={(e) => setAdmissionFee(e.target.value)} />
          </Field>
        </div>
      )}
    </GlassDialog>
  );
}
