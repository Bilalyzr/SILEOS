import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GlassDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { campusAcademics } from "@/api/campus-admin-academics";
import type { ExamPaper } from "@/types/campus-academics";
import { notify } from "../shared/kit";

/** Teachers free for this session are offered; the busy ones are greyed with what they are already doing. */
export function AssignModal({ institutionId, paper, onClose }: { institutionId: number; paper: ExamPaper | null; onClose: () => void }) {
  const qc = useQueryClient();
  const teachers = useQuery({ queryKey: ["desk-free-teachers", institutionId, paper?.id], queryFn: () => campusAcademics.freeTeachers(institutionId, paper!.id), enabled: paper !== null });
  const assign = useMutation({
    mutationFn: (memberId: number) => campusAcademics.assign(institutionId, paper!.id, memberId),
    onSuccess: () => { notify.ok("Invigilator assigned; it shows on their /teacher/exams page"); void qc.invalidateQueries({ queryKey: ["desk-schedule", institutionId] }); onClose(); },
    onError: (e) => { notify.fail(e); void teachers.refetch(); },
  });
  const assigned = new Set((paper?.invigilators ?? []).map((i) => i.member_id));
  return (
    <GlassDialog open={paper !== null} onOpenChange={(o) => !o && onClose()} title={paper ? `Invigilator · ${paper.course} · ${paper.hall}` : "Invigilator"} description={paper ? `${paper.date}, ${paper.start_time}–${paper.end_time}` : undefined}
      actions={<Button variant="outline" onClick={onClose}>Close</Button>}>
      <ul className="max-h-72 space-y-1 overflow-auto" data-testid="invigilator-picker">
        {(teachers.data ?? []).map((t) => (
          <li key={t.member_id} className="flex items-center justify-between gap-2 rounded-md border border-ink-900/10 px-3 py-2 text-sm">
            <span className={t.free ? "" : "text-ink-400"}>{t.name}{!t.free ? <span className="ml-2 text-xs text-red-700">busy: {t.busy_with}</span> : null}</span>
            <Button size="sm" variant="outline" disabled={!t.free || assigned.has(t.member_id) || assign.isPending} onClick={() => assign.mutate(t.member_id)}>{assigned.has(t.member_id) ? "Assigned" : "Assign"}</Button>
          </li>
        ))}
        {teachers.isLoading ? <li className="text-sm text-ink-500">Checking who is free…</li> : null}
      </ul>
    </GlassDialog>
  );
}
