import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type HostelDashboard } from "@/api/campus-hostel";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { ActionStripCard, type ActionStripItem } from "@/components/analytics/DashboardCanvas";
import { Button } from "@/components/ui/button";
import { errorMessage, formatTime } from "@/components/institutions/CampusOsPrimitives";
import { KIND_LABEL } from "../pass-helpers";

const TONE = "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold";

/** Overdue returns first, then passes waiting for a decision. Five rows at most, with a one-click Check in / Approve. */
export function PassQueueCard({ iid, rows, onChanged }: { iid: number; rows: HostelDashboard["pass_queue"]; onChanged: () => void }) {
  const act = useMutation({
    mutationFn: (row: HostelDashboard["pass_queue"][number]) => (row.queue === "overdue" ? hostelApi.gateIn(iid, row.id) : hostelApi.approvePass(iid, row.id)),
    onSuccess: (row) => { toast.success(row.status === "approved" ? "Pass approved" : `${row.student_name} checked in`); onChanged(); },
    onError: (cause) => toast.error(errorMessage(cause, "That could not be done.")),
  });
  const items: ActionStripItem[] = rows.slice(0, 5).map((p) => ({
    id: p.id,
    primary: p.student_name ?? "Student",
    secondary: p.queue === "overdue" ? `${KIND_LABEL[p.kind]} · was due ${formatTime(p.returns_at)}` : KIND_LABEL[p.kind],
    status: p.queue === "overdue" ? <span className={`${TONE} border-rose-300 bg-rose-50 text-rose-700`}>Overdue</span> : <span className={`${TONE} border-amber-300 bg-amber-50 text-amber-800`}>Pending</span>,
    action: (
      <PermissionGate permission="hostel.gatepass.approve">
        <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => act.mutate(p)}>{p.queue === "overdue" ? "Check in" : "Approve"}</Button>
      </PermissionGate>
    ),
  }));
  return <ActionStripCard title="Pending gate passes & overdue returns" items={items} viewAllTo="/hostel/gate-passes" emptyMessage="No passes waiting and nobody overdue." />;
}
