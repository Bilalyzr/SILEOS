import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { campusAcademics } from "@/api/campus-admin-academics";
import { notify } from "../shared/kit";

/** Summary first, then publish: computes official SGPA/CGPA and pushes report cards to every student. */
export function PublishConfirm({ institutionId, cycleId, open, onClose }: { institutionId: number; cycleId: number; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const preview = useQuery({ queryKey: ["desk-preview", institutionId, cycleId], queryFn: () => campusAcademics.publishPreview(institutionId, cycleId), enabled: open });
  const run = useMutation({
    mutationFn: () => campusAcademics.publish(institutionId, cycleId),
    onSuccess: (r) => { notify.ok(`Results published for ${r.results_published} students`); for (const k of ["desk-cycles", "desk-moderation", "desk-preview", "desk-schedule"]) void qc.invalidateQueries({ queryKey: [k, institutionId] }); onClose(); },
    onError: notify.fail,
  });
  const p = preview.data;
  const message = !p ? "Checking the sheets…" : p.can_publish
    ? `${p.approved} of ${p.sheets} sheets approved. Results, SGPA and CGPA will be computed for ${p.students} students${p.withheld ? ` (${p.withheld} withheld for dues)` : ""}${p.with_arrears ? `, ${p.with_arrears} with arrears` : ""}, and report cards go to their dashboards at once.`
    : `Cannot publish yet: ${p.blockers.join("; ")}.`;
  return <ConfirmModal open={open} title="Publish Exam Results" message={message} confirmLabel={p?.can_publish ? "Publish results" : "Close"} pending={run.isPending} onCancel={onClose} onConfirm={() => (p?.can_publish ? run.mutate() : onClose())} />;
}
