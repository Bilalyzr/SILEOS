/**
 * Transport workspace sub-pages (Phase 3): /transport/{routes, vehicles,
 * drivers, allocation, trip-logs, maintenance}. The dashboard lives in
 * CampusRoleDashboard (the Manager account runs this workspace).
 */
import { useQuery } from "@tanstack/react-query";
import { usePermission } from "@/auth/rbac/usePermission";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { WorkspaceFrame, PendingBackendNotice, useWorkspace } from "./workspace-helpers";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { transportWorkspace, type TransportRoute } from "@/api/campus-workspaces";
import { Button } from "@/components/ui/button";

type Row = Record<string, unknown>;

// ---------------------------------------------------------------------------
// /transport/routes — routes, stops, timings, fee zones
// ---------------------------------------------------------------------------
export function TransportRoutes() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const query = useQuery({
    queryKey: ["ws-routes", ws?.institutionId],
    queryFn: () => transportWorkspace.routes(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="transport.routes.view"
      title="Routes & stops"
      subtitle="Routes, pickup/drop timings, occupancy and fee zones."
      actions={
        <PermissionGate permission="transport.routes.edit">
          <Button size="sm">Add route</Button>
        </PermissionGate>
      }
    >
      <DataTable<TransportRoute>
        rows={query.data ?? []}
        loading={query.isLoading}
        rowKey={(r) => r.id}
        searchKeys={["name", "fee_zone"]}
        searchPlaceholder="Search route…"
        exportCsv={{ filename: `routes-${ws?.institutionId ?? "campus"}` }}
        emptyTitle="No routes"
        columns={[
          { key: "name", header: "Route" },
          { key: "stops", header: "Stops" },
          { key: "students", header: "Students" },
          { key: "capacity", header: "Capacity" },
          { key: "fee_zone", header: "Fee zone" },
          {
            key: "edit", header: "",
            render: () => (
              <PermissionGate permission="transport.routes.edit">
                <Button variant="outline" size="sm">Edit</Button>
              </PermissionGate>
            ),
          },
        ] as DataTableColumn<TransportRoute>[]}
      />
    </WorkspaceFrame>
  );
}

// ---------------------------------------------------------------------------
// /transport/vehicles — fleet registry (TODO(api))
// ---------------------------------------------------------------------------
export function TransportVehicles() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const query = useQuery({
    queryKey: ["ws-vehicles", ws?.institutionId],
    queryFn: () => transportWorkspace.vehicles(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="transport.vehicles.view"
      title="Fleet registry"
      subtitle="Vehicles, capacity and insurance/FC expiry alerts."
      actions={<PendingBackendNotice apiMarker="transportWorkspace.vehicles" />}
    >
      <DataTable<Row>
        rows={query.data ?? []}
        rowKey={(r) => Number(r.id)}
        exportCsv={{ filename: `fleet-${ws?.institutionId ?? "campus"}` }}
        emptyTitle="No vehicles"
        emptyDescription="Awaiting the fleet backend endpoint."
        columns={[
          { key: "registration", header: "Registration" },
          { key: "capacity", header: "Capacity" },
          { key: "insurance_expiry", header: "Insurance expiry" },
          { key: "fc_expiry", header: "FC expiry" },
          {
            key: "manage", header: "",
            render: () => (
              <PermissionGate permission="transport.vehicles.manage">
                <Button variant="outline" size="sm">Manage</Button>
              </PermissionGate>
            ),
          },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

// ---------------------------------------------------------------------------
// /transport/drivers — drivers & attendants (TODO(api))
// ---------------------------------------------------------------------------
export function TransportDrivers() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const query = useQuery({
    queryKey: ["ws-drivers", ws?.institutionId],
    queryFn: () => transportWorkspace.drivers(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="transport.drivers.view"
      title="Drivers & attendants"
      subtitle="Licence expiry tracking and assigned routes."
      actions={<PendingBackendNotice apiMarker="transportWorkspace.drivers" />}
    >
      <DataTable<Row>
        rows={query.data ?? []}
        rowKey={(r) => Number(r.id)}
        filters={[
          {
            key: "route", label: "Route",
            options: Array.from(new Set((query.data ?? []).map((r) => String(r.route ?? "")).filter(Boolean))).map((rt) => ({ label: rt, value: rt })),
            predicate: (row, value) => String(row.route ?? "") === value,
          },
        ]}
        exportCsv={{ filename: `drivers-${ws?.institutionId ?? "campus"}` }}
        emptyTitle="No drivers"
        emptyDescription="Awaiting the drivers backend endpoint."
        columns={[
          { key: "name", header: "Name" },
          { key: "route", header: "Assigned route" },
          { key: "attendant", header: "Attendant" },
          { key: "license_expiry", header: "Licence expiry" },
          {
            key: "manage", header: "",
            render: () => (
              <PermissionGate permission="transport.drivers.manage">
                <Button variant="outline" size="sm">Manage</Button>
              </PermissionGate>
            ),
          },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

// ---------------------------------------------------------------------------
// /transport/allocation — bus pass allocation (TODO(api))
// ---------------------------------------------------------------------------
export function TransportAllocation() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const query = useQuery({
    queryKey: ["ws-allocation", ws?.institutionId],
    queryFn: () => transportWorkspace.allocation(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="transport.assignments.view"
      title="Bus pass allocation"
      subtitle="Student/staff allocation, route capacity and the bus fee badge."
      actions={<PendingBackendNotice apiMarker="transportWorkspace.allocation" />}
    >
      <DataTable<Row>
        rows={query.data ?? []}
        rowKey={(r) => Number(r.id)}
        filters={[
          {
            key: "route", label: "Route",
            options: Array.from(new Set((query.data ?? []).map((r) => String(r.route ?? "")).filter(Boolean))).map((rt) => ({ label: rt, value: rt })),
            predicate: (row, value) => String(row.route ?? "") === value,
          },
          {
            key: "pass_status", label: "Pass",
            options: [
              { label: "Active", value: "active" },
              { label: "Pending", value: "pending" },
              { label: "Expired", value: "expired" },
            ],
            predicate: (row, value) => String(row.pass_status ?? "").toLowerCase().includes(value),
          },
        ]}
        exportCsv={{ filename: `bus-passes-${ws?.institutionId ?? "campus"}` }}
        emptyTitle="No allocations"
        emptyDescription="Awaiting the allocation backend endpoint."
        columns={[
          { key: "student", header: "Passenger" },
          { key: "route", header: "Route" },
          { key: "pass_status", header: "Pass", render: (r) => <StatusBadge status={String(r.pass_status ?? "")} /> },
          { key: "fee_status", header: "Bus fee", render: (r) => <StatusBadge status={String(r.fee_status ?? "")} /> },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

// ---------------------------------------------------------------------------
// /transport/trip-logs — daily trips (TODO(api))
// ---------------------------------------------------------------------------
export function TransportTripLogs() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const query = useQuery({
    queryKey: ["ws-trips", ws?.institutionId],
    queryFn: () => transportWorkspace.tripLogs(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="transport.trips.view"
      title="Trip logs"
      subtitle="Daily departure/arrival logs and incident notes."
      actions={<PendingBackendNotice apiMarker="transportWorkspace.tripLogs" />}
    >
      <DataTable<Row>
        rows={query.data ?? []}
        rowKey={(r) => Number(r.id)}
        filters={[
          {
            key: "route", label: "Route",
            options: Array.from(new Set((query.data ?? []).map((r) => String(r.route ?? "")).filter(Boolean))).map((rt) => ({ label: rt, value: rt })),
            predicate: (row, value) => String(row.route ?? "") === value,
          },
        ]}
        exportCsv={{ filename: `trip-logs-${ws?.institutionId ?? "campus"}` }}
        emptyTitle="No trip logs"
        emptyDescription="Awaiting the trip-log backend endpoint."
        columns={[
          { key: "route", header: "Route" },
          { key: "departure", header: "Departure" },
          { key: "arrival", header: "Arrival" },
          { key: "incident", header: "Incident notes" },
          {
            key: "manage", header: "",
            render: () => (
              <PermissionGate permission="transport.trips.manage">
                <Button variant="outline" size="sm">Log</Button>
              </PermissionGate>
            ),
          },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

// ---------------------------------------------------------------------------
// /transport/maintenance — fuel, servicing, repairs (TODO(api))
// ---------------------------------------------------------------------------
export function TransportMaintenance() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const query = useQuery({
    queryKey: ["ws-maintenance", ws?.institutionId],
    queryFn: () => transportWorkspace.maintenance(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="transport.maintenance.view"
      title="Maintenance"
      subtitle="Fuel logs, servicing schedule and repair tickets."
      actions={<PendingBackendNotice apiMarker="transportWorkspace.maintenance" />}
    >
      <DataTable<Row>
        rows={query.data ?? []}
        rowKey={(r) => Number(r.id)}
        emptyTitle="No maintenance records"
        emptyDescription="Awaiting the maintenance backend endpoint."
        columns={[
          { key: "vehicle", header: "Vehicle" },
          { key: "kind", header: "Type" },
          { key: "due_at", header: "Due" },
          { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status ?? "")} /> },
          {
            key: "manage", header: "",
            render: () => (
              <PermissionGate permission="transport.maintenance.manage">
                <Button variant="outline" size="sm">Manage</Button>
              </PermissionGate>
            ),
          },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}
