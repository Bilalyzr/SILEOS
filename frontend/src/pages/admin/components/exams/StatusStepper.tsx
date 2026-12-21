import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { campusAcademics } from "@/api/campus-admin-academics";
import type { ExamCycle } from "@/types/campus-admin";
import { notify } from "../shared/kit";

export const STEPS = ["DRAFT", "SCHEDULED", "MARKS_COLLECTING", "MODERATION", "PUBLISHED"] as const;
const LABEL: Record<string, string> = { DRAFT: "Draft", SCHEDULED: "Scheduled", MARKS_COLLECTING: "Marks Collecting", MODERATION: "Moderation", PUBLISHED: "Published" };

/** Draft → Scheduled → Marks Collecting → Moderation → Published. The last step is Publish Exam Results, not a button here. */
export function StatusStepper({ institutionId, cycle }: { institutionId: number; cycle: ExamCycle }) {
  const qc = useQueryClient();
  const at = STEPS.indexOf(cycle.status as (typeof STEPS)[number]);
  const move = useMutation({
    mutationFn: (status: string) => campusAcademics.saveCycle(institutionId, { name: cycle.name, academic_year: cycle.academic_year, term_label: cycle.term_label, starts_on: cycle.start_date, ends_on: cycle.end_date, status }, cycle.id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["desk-cycles", institutionId] }),
    onError: notify.fail,
  });
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="status-stepper">
      <ol className="flex flex-wrap items-center gap-1 text-xs">
        {STEPS.map((s, i) => <li key={s} className={`rounded-full px-2 py-1 ${i === at ? "bg-copper-500 text-white" : i < at ? "bg-limestone-200 text-ink-700" : "border border-ink-900/15 text-ink-500"}`}>{LABEL[s]}</li>)}
      </ol>
      <PermissionGate permission="exams.schedule.manage">
        {at > 0 && at < 4 ? <Button size="sm" variant="outline" disabled={move.isPending} onClick={() => move.mutate(STEPS[at - 1])}>Back to {LABEL[STEPS[at - 1]]}</Button> : null}
        {at >= 0 && at < 3 ? <Button size="sm" disabled={move.isPending} onClick={() => move.mutate(STEPS[at + 1])}>Move to {LABEL[STEPS[at + 1]]}</Button> : null}
      </PermissionGate>
    </div>
  );
}
