import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GlassDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { campusAcademics } from "@/api/campus-admin-academics";
import { Field, NativeSelect, TextInput, notify } from "../shared/kit";

const REASONS = [{ value: "MEDICAL", label: "Medical" }, { value: "OFFICIAL", label: "Official / on duty" }, { value: "OTHER", label: "Other" }];

/** Grant a condonation for one exam cycle. The attendance on record is stored, not what is typed here. */
export function CondonationModal({ institutionId, studentId, open, onClose }: { institutionId: number; studentId: number | null; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [student, setStudent] = React.useState("");
  const [cycle, setCycle] = React.useState("");
  const [type, setType] = React.useState("MEDICAL");
  const [reason, setReason] = React.useState("");
  React.useEffect(() => { if (open) { setStudent(studentId ? String(studentId) : ""); setCycle(""); setReason(""); setType("MEDICAL"); } }, [open, studentId]);
  const students = useQuery({ queryKey: ["desk-students", institutionId], queryFn: () => campusAcademics.students(institutionId), enabled: open });
  const cycles = useQuery({ queryKey: ["desk-cycles", institutionId], queryFn: () => campusAcademics.cycles(institutionId), enabled: open });
  const grant = useMutation({
    mutationFn: () => campusAcademics.grantCondonation(institutionId, { student_member_id: Number(student), exam_cycle_id: Number(cycle), reason_type: type, reason: reason.trim() }),
    onSuccess: () => { notify.ok("Condonation granted; the hall ticket attendance gate is cleared"); for (const k of ["desk-condonations", "desk-attendance"]) void qc.invalidateQueries({ queryKey: [k, institutionId] }); onClose(); },
    onError: notify.fail,
  });
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && onClose()} title="Grant condonation"
      description="Clears the attendance gate on the hall ticket for the chosen cycle. Fee dues still apply."
      actions={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!student || !cycle || reason.trim().length < 3 || grant.isPending} onClick={() => grant.mutate()}>{grant.isPending ? "Granting…" : "Grant condonation"}</Button></>}>
      <div className="space-y-3">
        <Field label="Student"><NativeSelect value={student} onChange={setStudent} placeholder="Select a student" options={(students.data ?? []).map((s) => ({ value: String(s.member_id), label: `${s.name}${s.roll_no ? ` · ${s.roll_no}` : ""}` }))} /></Field>
        <Field label="Exam cycle"><NativeSelect value={cycle} onChange={setCycle} placeholder="Select a cycle" options={(cycles.data ?? []).filter((c) => c.status !== "PUBLISHED").map((c) => ({ value: String(c.id), label: c.name }))} /></Field>
        <Field label="Reason type"><NativeSelect value={type} onChange={setType} options={REASONS} /></Field>
        <Field label="Details" hint="For example the certificate or order this rests on."><TextInput value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </div>
    </GlassDialog>
  );
}
