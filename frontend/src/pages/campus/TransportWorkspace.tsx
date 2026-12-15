/**
 * Transport workspace sub-pages (Phase 3): /transport/{routes, vehicles,
 * drivers, allocation, trip-logs, maintenance}. The dashboard lives in
 * CampusRoleDashboard (the Manager account runs this workspace).
 */
import { useQuery } from "@tanstack/react-query";
import { usePermission } from "@/auth/rbac/usePermission";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { WorkspaceFrame, PendingBackendNotice, useWorkspace } from "./workspace-helpers";
import { RoutesPage } from "@/pages/transport/components/RoutesPage";
import { VehiclesPage } from "@/pages/transport/components/VehiclesPage";
import { DriversPage } from "@/pages/transport/components/DriversPage";
import { AllocationPage } from "@/pages/transport/components/AllocationPage";
import { TripLogsPage } from "@/pages/transport/components/TripLogsPage";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { transportWorkspace } from "@/api/campus-workspaces";
import { Button } from "@/components/ui/button";

type Row = Record<string, unknown>;

// ---------------------------------------------------------------------------
// /transport/routes — routes, stops, timings, fee zones
// ---------------------------------------------------------------------------
export function TransportRoutes() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="transport.routes.view"
      title="Routes & stops"
      subtitle="Routes, pickup/drop timings, occupancy and fee zones."
    >
      {ws ? <RoutesPage iid={ws.institutionId} /> : null}
    </WorkspaceFrame>
  );
}

// ---------------------------------------------------------------------------
// /transport/vehicles — fleet registry (TODO(api))
// ---------------------------------------------------------------------------
export function TransportVehicles() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="transport.vehicles.view"
      title="Vehicles & fleet compliance"
      subtitle="Fleet registry, compliance vault and renewals."
    >
      {ws ? <VehiclesPage iid={ws.institutionId} /> : null}
    </WorkspaceFrame>
  );
}

// ---------------------------------------------------------------------------
// /transport/drivers — drivers & attendants (TODO(api))
// ---------------------------------------------------------------------------
export function TransportDrivers() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="transport.drivers.view"
      title="Drivers & attendants"
      subtitle="Crew directory, licence alerts and the shift roster."
    >
      {ws ? <DriversPage iid={ws.institutionId} /> : null}
    </WorkspaceFrame>
  );
}

// ---------------------------------------------------------------------------
// /transport/allocation — bus pass allocation (TODO(api))
// ---------------------------------------------------------------------------
export function TransportAllocation() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="transport.assignments.view"
      title="Rider allocation & bus passes"
      subtitle="Seats, digital passes, transfers and cancellations."
    >
      {ws ? <AllocationPage iid={ws.institutionId} /> : null}
    </WorkspaceFrame>
  );
}

// ---------------------------------------------------------------------------
// /transport/trip-logs — daily trips (TODO(api))
// ---------------------------------------------------------------------------
export function TransportTripLogs() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="transport.trips.view"
      title="Daily trips & dispatch"
      subtitle="Live dispatch board, boarding counts and incident logs."
    >
      {ws ? <TripLogsPage iid={ws.institutionId} /> : null}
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
