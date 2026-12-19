/** Leave history table with cancel-with-confirmation. */
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { cancelLeave, keys } from "./profile-api";
import { LEAVE_LABELS, canCancelLeave, fmtDate, todayIso } from "./profile-helpers";
import type { LeaveRequest } from "./profile-types";

export function LeaveHistory({ iid, leave }: { iid: number; leave: readonly LeaveRequest[] }) {
  const client = useQueryClient();
  const [target, setTarget] = useState<LeaveRequest | null>(null);
  const cancel = useMutation({
    mutationFn: (l: LeaveRequest) => cancelLeave(iid, l.id),
    onSuccess: () => { setTarget(null); void client.invalidateQueries({ queryKey: keys.leave(iid) }); void client.invalidateQueries({ queryKey: keys.balances(iid) }); },
  });
  const today = todayIso();
  const columns: DataTableColumn<LeaveRequest>[] = [
    { key: "type_name", header: "Type", render: (l) => l.type_name || l.type_code || "—" },
    { key: "starts_on", header: "Dates", className: "tabular-nums", render: (l) => `${fmtDate(l.starts_on)} – ${fmtDate(l.ends_on)}` },
    { key: "days", header: "Days", className: "w-16 tabular-nums" },
    { key: "status", header: "Status", className: "w-28", render: (l) => <StatusBadge status={l.status} label={LEAVE_LABELS[l.status]} /> },
    { key: "decision_note", header: "Decision note", render: (l) => l.decision_note || "—" },
    { key: "id", header: "", className: "w-24 text-right", render: (l) => (canCancelLeave(l, today)
      ? <Button type="button" size="sm" variant="ghost" aria-label={`Cancel leave from ${fmtDate(l.starts_on)}`} onClick={() => setTarget(l)}>Cancel</Button> : null) },
  ];
  return (
    <section className="space-y-2" aria-label="Leave history">
      <h2 className="text-base font-semibold text-ink-900">Leave history</h2>
      <DataTable<LeaveRequest> rows={leave} rowKey={(l) => l.id} columns={columns} searchKeys={["type_name", "status", "note"]} searchPlaceholder="Search leave…"
        emptyTitle="No leave requests" emptyDescription="Your leave requests and their decisions appear here." />
      <ConfirmModal open={target !== null} danger title="Cancel this leave request?" confirmLabel="Cancel leave" pending={cancel.isPending}
        message={<>{target ? `${fmtDate(target.starts_on)} – ${fmtDate(target.ends_on)}` : ""} will be withdrawn. {cancel.isError ? errorMessage(cancel.error, "") : ""}</>}
        onCancel={() => setTarget(null)} onConfirm={() => target && cancel.mutate(target)} />
    </section>
  );
}
