/** Status control for an intervention: only the legal next states are offered. */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { progressKeys, setInterventionStatus } from "./progress-api";
import { legalNext } from "./progress-helpers";
import { STATUS_LABELS, type Intervention, type InterventionStatus } from "./progress-types";

const VERB: Record<InterventionStatus, string> = { open: "Reopen", in_progress: "Start", resolved: "Resolve" };

export function StatusButtons({ iid, item }: { iid: number; item: Intervention }) {
  const client = useQueryClient();
  const move = useMutation({
    mutationFn: (s: InterventionStatus) => setInterventionStatus(iid, item.id, s),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: progressKeys.interventions(iid) });
      void client.invalidateQueries({ queryKey: ["teacher-progress", iid] });
    },
  });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <StatusBadge status={item.status} label={STATUS_LABELS[item.status]} />
      {legalNext(item.status).map((s) => (
        <Button key={s} type="button" size="sm" variant="outline" disabled={move.isPending} aria-label={`${VERB[s]} ${item.student_name}: ${item.trigger_reason}`} onClick={() => move.mutate(s)}>
          {s === "open" ? "Open" : s === "in_progress" ? "In Progress" : "Resolved"}
        </Button>
      ))}
      {move.isError ? <span role="alert" className="text-xs text-rose-600">{errorMessage(move.error, "Could not change the status.")}</span> : null}
    </div>
  );
}
