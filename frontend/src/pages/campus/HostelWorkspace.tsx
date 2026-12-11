/**
 * Hostel workspace sub-pages (Phase 3): /hostel/{buildings-rooms, allocation,
 * residents, roll-call, gate-passes, mess, complaints}. The dashboard lives in
 * CampusRoleDashboard.
 */
import { useQuery } from "@tanstack/react-query";
import { usePermission } from "@/auth/rbac/usePermission";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { WorkspaceFrame, PendingBackendNotice, useWorkspace } from "./workspace-helpers";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { hostelWorkspace, type HostelBlock, type HostelPass } from "@/api/campus-workspaces";
import { Button } from "@/components/ui/button";

type Row = Record<string, unknown>;

// ---------------------------------------------------------------------------
// /hostel/buildings-rooms — blocks, rooms, beds
// ---------------------------------------------------------------------------
export function HostelBuildingsRooms() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const query = useQuery({
    queryKey: ["ws-blocks", ws?.institutionId],
    queryFn: () => hostelWorkspace.blocks(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="hostel.blocks.view"
      title="Buildings & rooms"
      subtitle="Blocks, room types and total vs occupied beds."
    >
      <DataTable<HostelBlock>
        rows={query.data ?? []}
        loading={query.isLoading}
        rowKey={(r) => r.id}
        searchKeys={["name", "gender"]}
        searchPlaceholder="Search block…"
        emptyTitle="No hostel blocks"
        columns={[
          { key: "name", header: "Block" },
          { key: "gender", header: "Gender" },
          { key: "rooms", header: "Rooms" },
          { key: "capacity", header: "Total beds" },
          { key: "allocated", header: "Occupied beds" },
          {
            key: "manage", header: "",
            render: () => (
              <PermissionGate permission="hostel.blocks.manage">
                <Button variant="outline" size="sm">Manage</Button>
              </PermissionGate>
            ),
          },
        ] as DataTableColumn<HostelBlock>[]}
      />
    </WorkspaceFrame>
  );
}

// ---------------------------------------------------------------------------
// /hostel/allocation — assign bed, transfer, vacate
// ---------------------------------------------------------------------------
export function HostelAllocation() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const query = useQuery({
    queryKey: ["ws-occupancy", ws?.institutionId],
    queryFn: () => hostelWorkspace.occupancy(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="hostel.rooms.allocate"
      title="Bed allocation"
      subtitle="Assign students to beds, transfer rooms and vacate."
      actions={
        <PermissionGate permission="hostel.rooms.allocate">
          <Button size="sm">Allocate a bed</Button>
        </PermissionGate>
      }
    >
      <pre className="overflow-x-auto rounded-lg border border-ink-900/10 bg-white p-4 text-xs text-ink-700">
        {JSON.stringify(query.data ?? { message: "No occupancy data yet" }, null, 2)}
      </pre>
    </WorkspaceFrame>
  );
}

// ---------------------------------------------------------------------------
// /hostel/residents — directory (TODO(api))
// ---------------------------------------------------------------------------
export function HostelResidents() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const query = useQuery({
    queryKey: ["ws-residents", ws?.institutionId],
    queryFn: () => hostelWorkspace.residents(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="hostel.residents.view"
      title="Residents"
      subtitle="Hosteller directory with room, emergency contacts and the hostel fee badge."
      actions={<PendingBackendNotice apiMarker="hostelWorkspace.residents" />}
    >
      <DataTable<Row>
        rows={query.data ?? []}
        rowKey={(r) => Number(r.member_id)}
        filters={[
          {
            key: "block", label: "Block",
            options: Array.from(new Set((query.data ?? []).map((r) => String(r.block ?? "")).filter(Boolean))).map((b) => ({ label: b, value: b })),
            predicate: (row, value) => String(row.block ?? "") === value,
          },
          {
            key: "fee_status", label: "Hostel fee",
            options: [
              { label: "Paid", value: "paid" },
              { label: "Pending", value: "pending" },
              { label: "Partial", value: "partial" },
            ],
            predicate: (row, value) => String(row.fee_status ?? "").toLowerCase().includes(value),
          },
        ]}
        exportCsv={{ filename: `residents-${ws?.institutionId ?? "campus"}` }}
        emptyTitle="No residents"
        emptyDescription="Awaiting the residents backend endpoint."
        columns={[
          { key: "student", header: "Resident" },
          { key: "block", header: "Block" },
          { key: "room", header: "Room" },
          { key: "emergency_contact", header: "Emergency contact" },
          { key: "fee_status", header: "Hostel fee", render: (r) => <StatusBadge status={String(r.fee_status ?? "")} /> },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

// ---------------------------------------------------------------------------
// /hostel/roll-call — night attendance (TODO(api))
// ---------------------------------------------------------------------------
export function HostelRollCall() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const query = useQuery({
    queryKey: ["ws-rollcall", ws?.institutionId],
    queryFn: () => hostelWorkspace.rollCall(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="hostel.rollcall.view"
      title="Night roll call"
      subtitle="Daily night attendance marking and absent alerts."
      actions={<PendingBackendNotice apiMarker="hostelWorkspace.rollCall" />}
    >
      <DataTable<Row>
        rows={query.data ?? []}
        rowKey={(r) => Number(r.id)}
        emptyTitle="No roll-call sheet"
        emptyDescription="Awaiting the roll-call backend endpoint."
        columns={[
          { key: "room", header: "Room" },
          { key: "student", header: "Resident" },
          { key: "present", header: "Present", render: (r) => <StatusBadge status={r.present ? "approved" : "overdue"} label={r.present ? "present" : "absent"} /> },
          {
            key: "mark", header: "",
            render: () => (
              <PermissionGate permission="hostel.rollcall.mark">
                <Button variant="outline" size="sm">Mark</Button>
              </PermissionGate>
            ),
          },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

// ---------------------------------------------------------------------------
// /hostel/gate-passes — outing queue + approve/reject
// ---------------------------------------------------------------------------
export function HostelGatePasses() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const query = useQuery({
    queryKey: ["ws-passes", ws?.institutionId],
    queryFn: () => hostelWorkspace.passes(ws!.institutionId),
    enabled: !!ws,
  });
  const canDecide = usePermission().can("hostel.gatepass.approve");
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="hostel.gatepass.view"
      title="Gate passes"
      subtitle="Outing/leave requests, decisions and check-in/out logs."
    >
      <DataTable<HostelPass>
        rows={query.data ?? []}
        loading={query.isLoading}
        rowKey={(r) => r.id}
        searchKeys={["student", "kind"]}
        searchPlaceholder="Search student…"
        filters={[
          {
            key: "status", label: "Status",
            options: [
              { label: "Pending", value: "pending" },
              { label: "Approved", value: "approved" },
              { label: "Rejected", value: "rejected" },
            ],
            predicate: (row, value) => String(row.status ?? "").toLowerCase().includes(value),
          },
        ]}
        exportCsv={{ filename: `gate-passes-${ws?.institutionId ?? "campus"}` }}
        emptyTitle="No gate passes"
        columns={[
          { key: "student", header: "Student" },
          { key: "kind", header: "Type" },
          { key: "from_at", header: "From" },
          { key: "to_at", header: "Return" },
          { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status ?? "")} /> },
          {
            key: "decide", header: "",
            render: (r) =>
              canDecide && String(r.status ?? "") === "pending" ? (
                <div className="flex gap-1">
                  <Button size="sm" variant="outline">Approve</Button>
                  <Button size="sm" variant="outline">Reject</Button>
                </div>
              ) : null,
          },
        ] as DataTableColumn<HostelPass>[]}
      />
    </WorkspaceFrame>
  );
}

// ---------------------------------------------------------------------------
// /hostel/mess — menu & headcount (TODO(api))
// ---------------------------------------------------------------------------
export function HostelMess() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const query = useQuery({
    queryKey: ["ws-mess", ws?.institutionId],
    queryFn: () => hostelWorkspace.mess(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="hostel.mess.view"
      title="Mess"
      subtitle="Weekly menu, daily meal headcount and meal plans."
      actions={<PendingBackendNotice apiMarker="hostelWorkspace.mess" />}
    >
      <DataTable<Row>
        rows={query.data ?? []}
        rowKey={(r) => Number(r.id)}
        emptyTitle="No mess plan"
        emptyDescription="Awaiting the mess backend endpoint."
        columns={[
          { key: "day", header: "Day" },
          { key: "menu", header: "Menu" },
          { key: "headcount", header: "Headcount" },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

// ---------------------------------------------------------------------------
// /hostel/complaints — maintenance tickets (TODO(api))
// ---------------------------------------------------------------------------
export function HostelComplaints() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const query = useQuery({
    queryKey: ["ws-complaints", ws?.institutionId],
    queryFn: () => hostelWorkspace.complaints(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="hostel.complaints.view"
      title="Complaints & maintenance"
      subtitle="Room and facility tickets with resolution status."
      actions={<PendingBackendNotice apiMarker="hostelWorkspace.complaints" />}
    >
      <DataTable<Row>
        rows={query.data ?? []}
        rowKey={(r) => Number(r.id)}
        emptyTitle="No open tickets"
        emptyDescription="Awaiting the complaints backend endpoint."
        columns={[
          { key: "room", header: "Room" },
          { key: "issue", header: "Issue" },
          { key: "raised_by", header: "Raised by" },
          { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status ?? "")} /> },
          {
            key: "resolve", header: "",
            render: () => (
              <PermissionGate permission="hostel.complaints.manage">
                <Button variant="outline" size="sm">Resolve</Button>
              </PermissionGate>
            ),
          },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}
