import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type MessRebate } from "@/api/campus-hostel";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { errorMessage, formatDate } from "@/components/institutions/CampusOsPrimitives";
import { useRebates, useRefreshHostel } from "../hostel-queries";
import { rebateDays } from "../mess-helpers";
import { RejectDialog } from "./RejectDialog";

/**
 * Approve or reject rebate requests. Approval records the decision. It does not post a credit to Finance:
 * there is no mess rate to price the days at, so approved rebates are marked "credit not posted".
 */
export function RebatesPanel({ iid }: { iid: number }) {
  const rebates = useRebates(iid);
  const refresh = useRefreshHostel(iid);
  const [rejecting, setRejecting] = useState<MessRebate | null>(null);
  const [error, setError] = useState("");
  const approve = useMutation({
    mutationFn: (row: MessRebate) => hostelApi.approveRebate(iid, row.id),
    onSuccess: (row) => { toast.success(`Rebate approved for ${row.student_name}`); refresh(); },
    onError: (cause) => toast.error(errorMessage(cause, "The rebate could not be approved.")),
  });
  const reject = useMutation({
    mutationFn: (reason: string) => hostelApi.rejectRebate(iid, rejecting!.id, reason),
    onSuccess: () => { toast.success("Rebate rejected"); setRejecting(null); setError(""); refresh(); },
    onError: (cause) => setError(errorMessage(cause, "The rebate could not be rejected.")),
  });
  const columns: DataTableColumn<MessRebate>[] = [
    { key: "student_name", header: "Resident", render: (r) => r.student_name ?? "—" },
    { key: "dates", header: "Dates", render: (r) => `${formatDate(r.from_date)} – ${formatDate(r.to_date)}`, searchValue: (r) => r.from_date },
    { key: "days", header: "Days", render: (r) => <span className="tabular-nums">{rebateDays(r.from_date, r.to_date)}</span>, searchValue: () => "" },
    { key: "reason", header: "Reason", render: (r) => r.reason || "—" },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} />, searchValue: (r) => r.status },
    { key: "credit", header: "Finance credit", render: (r) => (r.status === "approved" ? <span className="text-xs text-amber-800">Not posted</span> : "—"), searchValue: () => "" },
    {
      key: "act", header: "", searchValue: () => "",
      render: (r) => r.status === "pending" && (
        <PermissionGate permission="hostel.mess.manage">
          <div className="flex justify-end gap-2">
            <Button size="sm" disabled={approve.isPending} onClick={() => approve.mutate(r)}>Approve</Button>
            <Button size="sm" variant="outline" onClick={() => setRejecting(r)}>Reject</Button>
          </div>
        </PermissionGate>
      ),
    },
  ];
  return (
    <div className="space-y-2">
      <DataTable<MessRebate> columns={columns} rows={rebates.data ?? []} rowKey={(r) => r.id} loading={rebates.isLoading} searchKeys={["student_name", "reason", "status"]} searchPlaceholder="Search rebates…" emptyTitle="No rebate requests" emptyDescription="Residents on long approved leave can request a mess rebate." pageSize={10} />
      <p className="text-xs text-ink-500">Approving records the decision. Finance applies the credit; this screen does not post it.</p>
      <RejectDialog open={!!rejecting} what="rebate" studentName={rejecting?.student_name ?? "resident"} pending={reject.isPending} error={error} onSubmit={(reason) => reject.mutate(reason)} onClose={() => { setRejecting(null); setError(""); }} />
    </div>
  );
}
