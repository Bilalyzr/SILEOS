import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusAdmin } from "@/api/campus-admin-domain";
import type { LeaveRow } from "@/types/campus-admin";
import { DAYS, Field, Pills, Section, TextInput, notify } from "../shared/kit";

type Filter = "pending" | "approved" | "rejected" | "all";
const TONE: Record<string, string> = { pending: "pending", approved: "approved", rejected: "rejected", cancelled: "cancelled" };

export function LeavesTab({ institutionId }: { institutionId: number }) {
  const qc = useQueryClient();
  const [filter, setFilter] = React.useState<Filter>("pending");
  const [open, setOpen] = React.useState<number | null>(null);
  const [reason, setReason] = React.useState("");
  const query = useQuery({ queryKey: ["desk-leaves", institutionId], queryFn: () => campusAdmin.leaves(institutionId) });
  const rows = query.data ?? [];
  const leave = rows.find((r) => r.id === open) ?? null;
  const decide = useMutation({
    mutationFn: (approve: boolean) => campusAdmin.decide(institutionId, "leave", open as number, approve, reason),
    onSuccess: (r) => {
      notify.ok(r.decision === "approved" ? "Leave approved; substitutes are on the timetable" : "Leave rejected");
      setReason(""); setOpen(null);
      for (const k of ["desk-leaves", "desk-workload"]) void qc.invalidateQueries({ queryKey: [k, institutionId] });
    },
    onError: notify.fail,
  });
  const shown = filter === "all" ? rows : rows.filter((r) => r.status === filter);
  const columns: DataTableColumn<LeaveRow>[] = [
    { key: "teacher", header: "Teacher" }, { key: "type", header: "Type" },
    { key: "dates", header: "Dates", searchValue: () => "", render: (r) => <span className="tabular-nums">{r.starts_on} → {r.ends_on} ({r.days}d)</span> },
    { key: "affected", header: "Classes affected", searchValue: () => "", render: (r) => <span className="tabular-nums">{r.affected_slots.length}</span> },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={TONE[r.status] ?? "neutral"} label={r.status} /> },
  ];
  if (query.isError) return <CampusOsError message="Leave requests could not be loaded." retry={() => void query.refetch()} />;
  const count = (f: Filter) => (f === "all" ? rows.length : rows.filter((r) => r.status === f).length);
  return (
    <div className="space-y-4">
      <Pills value={filter} onChange={setFilter} items={(["pending", "approved", "rejected", "all"] as const).map((f) => ({ key: f, label: f[0].toUpperCase() + f.slice(1), count: count(f) }))} />
      <DataTable<LeaveRow> columns={columns} rows={shown} loading={query.isLoading} rowKey={(r) => r.id} onRowClick={(r) => setOpen(r.id)}
        searchKeys={["teacher", "type"]} searchPlaceholder="Search leave requests…" emptyTitle="No leave requests" emptyDescription="Faculty requests from their profile page land here." />
      <DetailDrawer open={leave !== null} onClose={() => setOpen(null)} title={leave ? `${leave.teacher} · ${leave.type}` : "Leave"}>
        {leave ? (
          <div className="space-y-5">
            <p className="text-sm tabular-nums">{leave.starts_on} → {leave.ends_on} · {leave.days} day{leave.days === 1 ? "" : "s"}{leave.note ? ` · ${leave.note}` : ""}</p>
            <Section title="Timetable slots affected">
              {leave.affected_slots.length === 0 ? <p className="text-sm text-ink-500">No timetable slots fall in this leave.</p> : (
                <ul className="space-y-1 text-sm">{leave.affected_slots.map((s) => (
                  <li key={s.id} className="flex justify-between"><span>{DAYS[s.day_of_week]} · period {s.period_no}{s.room_no ? ` · ${s.room_no}` : ""}</span><span className="text-ink-600">{s.substitute || "no substitute yet"}</span></li>
                ))}</ul>
              )}
            </Section>
            <Section title="Substitutes nominated by the teacher">
              <p className="text-sm">{leave.nominated_substitutes.join(", ") || "None nominated"}</p>
            </Section>
            {leave.status === "pending" ? (
              <PermissionGate permission="staff.leave.approve">
                <Field label="Reason" hint="Required to reject. Approving tags the nominated substitute on the timetable."><TextInput value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
                <div className="flex gap-2">
                  <Button disabled={decide.isPending} onClick={() => decide.mutate(true)}>Approve</Button>
                  <Button variant="outline" disabled={!reason.trim() || decide.isPending} onClick={() => decide.mutate(false)}>Reject</Button>
                </div>
              </PermissionGate>
            ) : <p className="text-sm text-ink-500">{leave.decision_note || "Decided."}</p>}
          </div>
        ) : null}
      </DetailDrawer>
    </div>
  );
}
