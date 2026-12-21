import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusAdmin } from "@/api/campus-admin-domain";
import { campusOps } from "@/api/campus-admin-ops";
import type { RoomBooking } from "@/types/campus-ops";
import { Pills, Section, notify } from "../shared/kit";
import { DecisionModals } from "../approvals/DecisionModals";

type Filter = "pending" | "approved" | "all";
const span = (b: RoomBooking) => {
  const f = (s: string) => new Date(s).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
  return `${f(b.starts_at)} → ${new Date(b.ends_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`;
};

/** Faculty booking requests. A booking that overlaps another live booking carries a conflict flag, and the server refuses to approve it. */
export function BookingsPanel({ institutionId }: { institutionId: number }) {
  const qc = useQueryClient();
  const [filter, setFilter] = React.useState<Filter>("pending");
  const [target, setTarget] = React.useState<{ booking: RoomBooking; mode: "approve" | "reject" } | null>(null);
  const query = useQuery({ queryKey: ["desk-bookings", institutionId], queryFn: () => campusOps.bookings(institutionId) });
  const all = query.data ?? [];
  const rows = all.filter((b) => filter === "all" || b.status === filter);
  const decide = useMutation({
    mutationFn: ({ b, approve, note }: { b: RoomBooking; approve: boolean; note: string }) => campusAdmin.decide(institutionId, "facility_booking", b.id, approve, note),
    onSuccess: (r) => { notify.ok(r.decision === "approved" ? "Booking approved" : "Booking rejected"); for (const k of ["desk-bookings", "desk-rooms", "desk-approvals"]) void qc.invalidateQueries({ queryKey: [k, institutionId] }); setTarget(null); },
    onError: (e) => { notify.fail(e); setTarget(null); void query.refetch(); },
  });
  const columns: DataTableColumn<RoomBooking>[] = [
    { key: "room_name", header: "Room" }, { key: "member_name", header: "Requested by" },
    { key: "when", header: "When", searchValue: () => "", render: (b) => <span className="tabular-nums">{span(b)}</span> },
    { key: "purpose", header: "Purpose" },
    { key: "conflict", header: "Conflict", searchValue: () => "", render: (b) => (b.conflict ? <span className="text-red-700" data-testid="conflict-flag">⚠ Overlaps another booking</span> : <span className="text-ink-500">None</span>) },
    { key: "status", header: "Status", searchValue: (b) => b.status, render: (b) => <StatusBadge status={b.status === "pending" ? "pending" : b.status === "approved" ? "approved" : "rejected"} label={b.status} /> },
    { key: "actions", header: "", searchValue: () => "", render: (b) => b.status === "pending" ? (
      <PermissionGate permission="resources.bookings.manage"><span className="flex gap-1">
        <Button size="sm" onClick={() => setTarget({ booking: b, mode: "approve" })}>Approve</Button>
        <Button size="sm" variant="outline" onClick={() => setTarget({ booking: b, mode: "reject" })}>Reject</Button>
      </span></PermissionGate>) : null },
  ];
  if (query.isError) return <CampusOsError message="Bookings could not be loaded." retry={() => void query.refetch()} />;
  return (
    <Section title="Faculty booking requests">
      <Pills<Filter> value={filter} onChange={setFilter} items={[
        { key: "pending", label: "Pending", count: all.filter((b) => b.status === "pending").length }, { key: "approved", label: "Approved", count: all.filter((b) => b.status === "approved").length }, { key: "all", label: "All", count: all.length }]} />
      <DataTable<RoomBooking> columns={columns} rows={rows} loading={query.isLoading} rowKey={(b) => b.id} searchKeys={["room_name", "member_name", "purpose"]} searchPlaceholder="Search bookings…" emptyTitle="No bookings here" emptyDescription="Faculty requests from their Resources page appear here." />
      <DecisionModals mode={target?.mode ?? null} title={target ? `${target.booking.room_name} · ${target.booking.member_name}` : ""} pending={decide.isPending} onCancel={() => setTarget(null)}
        onApprove={() => decide.mutate({ b: target!.booking, approve: true, note: "" })} onReject={(note) => decide.mutate({ b: target!.booking, approve: false, note })} />
    </Section>
  );
}
