/** Per-student grading panel: attachment, student note, bounded score, feedback, Save Grade / Return for Revision / Next Ungraded. */
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Paperclip } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { gradeSubmission, keys } from "./courses-api";
import { formatDateTime, isHttpUrl, validateGrade } from "./courses-helpers";
import { SUBMISSION_STATUS_LABELS, type GradeResult, type StudentSubmission, type SubmissionsPayload, type TeacherAssignment } from "./courses-types";
import { Field } from "./Fields";

interface Props { iid: number; assignment: TeacherAssignment; submission: StudentSubmission; hasNext: boolean; onNext: () => void }

/** Folds a grade result into the cached drawer and table rows so counters change at once. */
function applyResult(client: ReturnType<typeof useQueryClient>, iid: number, id: number, res: GradeResult) {
  client.setQueryData<SubmissionsPayload>(keys.submissions(iid, id), (old) => old && {
    assignment: { ...old.assignment, ...res.counters },
    submissions: old.submissions.map((s) => (s.student_id === res.submission.student_id ? { ...s, ...res.submission } : s)),
  });
  client.setQueryData<TeacherAssignment[]>(keys.assignments(iid), (old) => old?.map((a) => (a.id === id ? { ...a, ...res.counters } : a)));
}

export function GradingPanel({ iid, assignment, submission: s, hasNext, onNext }: Props) {
  const client = useQueryClient();
  const [marks, setMarks] = useState(s.marks_obtained === null ? "" : String(s.marks_obtained));
  const [feedback, setFeedback] = useState(s.feedback ?? "");
  const [touched, setTouched] = useState(false);
  const [saved, setSaved] = useState("");
  const check = validateGrade(marks, assignment.max_marks);
  const canGrade = s.submitted_at !== null && assignment.status !== "DRAFT";

  const run = useMutation({
    mutationFn: (action: "grade" | "return") => gradeSubmission(iid, assignment.id, s.student_id, { action, marks_obtained: action === "grade" ? check.value : undefined, feedback: feedback.trim() }),
    onSuccess: (res, action) => { applyResult(client, iid, assignment.id, res); setSaved(action === "grade" ? "Grade saved." : "Returned for revision."); },
  });
  const grade = () => { setTouched(true); setSaved(""); if (check.valid) run.mutate("grade"); };
  const giveBack = () => { setSaved(""); if (feedback.trim()) run.mutate("return"); else setTouched(true); };

  return (
    <section className="space-y-3 rounded-xl border border-ink-900/10 bg-white p-4" aria-label={`Grading ${s.student_name}`}>
      <header className="flex items-start justify-between gap-2">
        <div><h3 className="font-semibold text-ink-900">{s.student_name}</h3><p className="text-xs text-ink-500">{s.submitted_at ? `Submitted ${formatDateTime(s.submitted_at)}` : "Nothing submitted yet"}</p></div>
        <StatusBadge status={s.status.toLowerCase()} label={SUBMISSION_STATUS_LABELS[s.status]} />
      </header>
      <div className="space-y-2 rounded-lg bg-limestone-50 p-3 text-sm">
        <p className="flex items-center gap-2"><Paperclip size={14} aria-hidden="true" />
          {s.attachment_url && isHttpUrl(s.attachment_url) ? <a href={s.attachment_url} target="_blank" rel="noopener noreferrer" className="text-copper-550 underline">Open attachment</a> : <span className="text-ink-500">No attachment link</span>}
        </p>
        <p className="whitespace-pre-wrap text-ink-700"><span className="font-medium">Student note: </span>{s.submission_note || "—"}</p>
      </div>
      {canGrade ? (
        <>
          <Field label={`Score (0 – ${assignment.max_marks})`} error={touched && !check.valid ? check.error : ""}>
            <Input type="number" inputMode="decimal" min={0} max={assignment.max_marks} step="0.5" value={marks} className="tabular-nums" onChange={(e) => { setMarks(e.target.value); setSaved(""); }} />
          </Field>
          <Field label="Feedback" hint="Required when returning work for revision"><Textarea rows={3} value={feedback} maxLength={4000} onChange={(e) => setFeedback(e.target.value)} /></Field>
          {run.isError ? <p role="alert" className="text-sm text-rose-600">{errorMessage(run.error, "Could not save.")}</p> : null}
          {saved ? <p role="status" className="text-sm text-emerald-700">{saved}</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={grade} disabled={run.isPending}>Save Grade</Button>
            <Button type="button" variant="outline" onClick={giveBack} disabled={run.isPending}>Return for Revision</Button>
            <Button type="button" variant="ghost" className="ml-auto" onClick={onNext} disabled={!hasNext}>Next Ungraded <ArrowRight size={14} aria-hidden="true" /></Button>
          </div>
        </>
      ) : (
        <div className="flex items-center justify-between gap-2"><p className="text-sm text-ink-500">Grading opens once this student submits.</p>
          <Button type="button" variant="ghost" onClick={onNext} disabled={!hasNext}>Next Ungraded <ArrowRight size={14} aria-hidden="true" /></Button></div>
      )}
    </section>
  );
}
