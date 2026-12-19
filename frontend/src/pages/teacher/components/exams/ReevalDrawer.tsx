/** Re-evaluation review drawer: original marks, student reason, revised marks and the required verification remark. */
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { Field } from "../courses/Fields";
import { keys, reviewReeval } from "./exams-api";
import type { Reevaluation } from "./exams-types";
import { validateMarks } from "./marks-helpers";

export const CLOSED_STATUSES = ["REJECTED", "COMPLETED"];
export const isClosed = (r: Reevaluation) => CLOSED_STATUSES.includes(r.status.toUpperCase());

export function ReevalDrawer({ iid, item, onClose }: { iid: number; item: Reevaluation; onClose: () => void }) {
  const client = useQueryClient();
  const closed = isClosed(item);
  const [revised, setRevised] = useState(item.revised_marks === null ? "" : String(item.revised_marks));
  const [remark, setRemark] = useState(item.remark ?? "");
  const [touched, setTouched] = useState(false);
  const check = validateMarks(revised, item.max_marks);
  const remarkError = remark.trim() ? "" : "A verification remark is required";
  const marksError = check.valid ? "" : check.blank ? "Enter the revised marks" : check.error;

  const run = useMutation({
    mutationFn: (outcome: "revise" | "reject") => reviewReeval(iid, item.id, outcome === "revise"
      ? { outcome, revised_marks: check.value ?? 0, remark: remark.trim() } : { outcome, remark: remark.trim() }),
    onSuccess: () => { void client.invalidateQueries({ queryKey: keys.reevals(iid) }); onClose(); },
  });
  const submit = (outcome: "revise" | "reject") => {
    setTouched(true);
    if (remarkError || (outcome === "revise" && marksError)) return;
    run.mutate(outcome);
  };

  return (
    <DetailDrawer open title={`Re-evaluation · ${item.student_name}`} onClose={onClose}
      footer={closed ? <Button type="button" variant="outline" onClick={onClose}>Close</Button> : (
        <>
          <Button type="button" variant="outline" disabled={run.isPending} onClick={() => submit("reject")}>Reject request</Button>
          <Button type="button" disabled={run.isPending} onClick={() => submit("revise")}>Save revised marks</Button>
        </>
      )}>
      <div className="space-y-4">
        <dl className="grid grid-cols-2 gap-3 rounded-lg bg-white p-3 text-sm">
          <div><dt className="text-xs text-ink-500">Exam · Subject</dt><dd className="font-medium text-ink-900">{item.exam_name} · {item.subject}</dd></div>
          <div><dt className="text-xs text-ink-500">Original marks</dt><dd className="font-medium tabular-nums text-ink-900">{item.original_marks ?? "—"} / {item.max_marks}</dd></div>
        </dl>
        <div className="rounded-lg bg-white p-3 text-sm"><p className="text-xs text-ink-500">Student&apos;s reason</p><p className="whitespace-pre-wrap text-ink-800">{item.reason || "—"}</p></div>
        <Field label={`Revised marks (0 – ${item.max_marks})`} error={touched && !closed ? marksError : ""}>
          <Input type="number" inputMode="decimal" min={0} max={item.max_marks} step="0.5" className="tabular-nums" value={revised} disabled={closed}
            onChange={(e) => setRevised(e.target.value)} />
        </Field>
        <Field label="Verification remark" error={touched && !closed ? remarkError : ""}>
          <Textarea rows={4} maxLength={2000} value={remark} disabled={closed} onChange={(e) => setRemark(e.target.value)} />
        </Field>
        {run.isError ? <p role="alert" className="text-sm text-rose-600">{errorMessage(run.error, "Could not save the review.")}</p> : null}
      </div>
    </DetailDrawer>
  );
}
