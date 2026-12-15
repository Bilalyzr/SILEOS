/**
 * Transport workspace sub-pages (Phases T2–T4): /transport/{routes, vehicles,
 * drivers, allocation, trip-logs, maintenance}. Each page composes the
 * focused components under pages/transport/components/. The dashboard lives
 * in CampusRoleDashboard (the Manager account runs this workspace).
 */
import { usePermission } from "@/auth/rbac/usePermission";
import { WorkspaceFrame, useWorkspace } from "./workspace-helpers";
import { AccessDenied } from "@/auth/rbac/AccessDenied";
import { hasPermission } from "@/config/permissions";
import { InfinityTrace } from "@/components/loading/InfinityTrace";
import { CampusWorkspaceShell } from "@/components/layout/CampusWorkspaceShell";
import { RoutesPage } from "@/pages/transport/components/RoutesPage";
import { VehiclesPage } from "@/pages/transport/components/VehiclesPage";
import { DriversPage } from "@/pages/transport/components/DriversPage";
import { AllocationPage } from "@/pages/transport/components/AllocationPage";
import { TripLogsPage } from "@/pages/transport/components/TripLogsPage";
import { MaintenancePage } from "@/pages/transport/components/MaintenancePage";
import { TransportDashboardPage } from "@/pages/transport/components/TransportDashboardPage";

// ---------------------------------------------------------------------------
export function TransportDashboard() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  // The dashboard renders its own CanvasHeader (Band 1 spec), so it mounts the
  // shell directly instead of the titled WorkspaceFrame.
  if (loading || !ws) return <InfinityTrace label="Opening transport operations" fullscreen />;
  if (!hasPermission(role, "transport.routes.view")) {
    return <AccessDenied permission="transport.routes.view" />;
  }
  return (
    <CampusWorkspaceShell role={role} institutionId={ws.institutionId} institutionName={ws.institutionName}>
      <TransportDashboardPage iid={ws.institutionId} />
    </CampusWorkspaceShell>
  );
}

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
export function TransportMaintenance() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="transport.maintenance.view"
      title="Fuel & maintenance"
      subtitle="Mileage tracking, garage workflow and fleet costs."
    >
      {ws ? <MaintenancePage iid={ws.institutionId} /> : null}
    </WorkspaceFrame>
  );
}
