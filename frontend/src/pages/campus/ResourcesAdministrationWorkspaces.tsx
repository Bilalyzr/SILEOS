/**
 * Resources and Administration workspace sub-pages (Phase 4):
 * /resources/{dashboard, library, bookings, inventory, issue-return,
 * procurement} and /administration/{settings, plan-usage,
 * trust-integrations, role-matrix, audit-logs}.
 */
import { useQuery } from "@tanstack/react-query";
import { usePermission } from "@/auth/rbac/usePermission";
import { PendingNotice } from "./AdminShared";
import type { Row } from "./AdminShared";
import { WorkspaceFrame, useWorkspace } from "./workspace-helpers";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { resourcesWorkspace, administrationWorkspace } from "@/api/campus-admin";
import { ROLE_PERMISSIONS } from "@/config/permissions";
import { CAMPUS_ROLE_LABELS } from "@/config/roles";

function useAdminPage(permission: Parameters<ReturnType<typeof usePermission>["can"]>[0]) {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  return { role, ws, loading, permission };
}

// ----------------------------- RESOURCES ------------------------------------

export function ResourcesDashboard() {
  const { role, ws, loading, permission } = useAdminPage("resources.library.view");
  const query = useQuery({
    queryKey: ["resources-list", ws?.institutionId],
    queryFn: () => resourcesWorkspace.list(ws!.institutionId),
    enabled: !!ws,
  });
  const items = query.data ?? [];
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Resources dashboard" subtitle="Library, bookings, inventory and procurement at a glance.">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-ink-900/10 bg-limestone-50 px-4 py-3">
          <p className="text-xs uppercase tracking-wider text-ink-500">Resources</p>
          <p className="text-xl font-semibold text-ink-900">{items.length}</p>
        </div>
        <div className="rounded-xl border border-ink-900/10 bg-limestone-50 px-4 py-3">
          <p className="text-xs uppercase tracking-wider text-ink-500">Bookings</p>
          <p className="text-xl font-semibold text-ink-900">—</p>
        </div>
        <div className="rounded-xl border border-ink-900/10 bg-limestone-50 px-4 py-3">
          <p className="text-xs uppercase tracking-wider text-ink-500">Inventory items</p>
          <p className="text-xl font-semibold text-ink-900">—</p>
        </div>
      </div>
    </WorkspaceFrame>
  );
}

export function ResourcesLibrary() {
  const { role, ws, loading, permission } = useAdminPage("resources.library.view");
  const query = useQuery({
    queryKey: ["resources-list", ws?.institutionId],
    queryFn: () => resourcesWorkspace.list(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Library" subtitle="Campus resource library.">
      <DataTable<Row>
        rows={query.data ?? []} loading={query.isLoading}
        rowKey={(r) => Number(r.id)}
        searchKeys={["title", "name"]}
        searchPlaceholder="Search resources…"
        emptyTitle="No resources"
        columns={[
          { key: "title", header: "Resource", render: (r) => String(r.title ?? r.name ?? "—") },
          { key: "audience", header: "Audience", render: (r) => <StatusBadge status={String(r.audience ?? "all")} /> },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function ResourcesBookings() {
  const { role, ws, loading, permission } = useAdminPage("resources.bookings.view");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Bookings" subtitle="Facility and resource bookings."
      actions={<PendingNotice apiMarker="bookings adapter — backend pending" />}>
      <DataTable<Row>
        rows={[]} rowKey={(r) => Number(r.id)}
        emptyTitle="No bookings"
        emptyDescription="Awaiting the bookings backend endpoint."
        columns={[
          { key: "resource", header: "Resource" },
          { key: "booked_by", header: "Booked by" },
          { key: "at", header: "When" },
          { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status ?? "")} /> },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function ResourcesInventory() {
  const { role, ws, loading, permission } = useAdminPage("resources.inventory.view");
  const query = useQuery({
    queryKey: ["resources-inventory", ws?.institutionId],
    queryFn: () => resourcesWorkspace.inventory(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Inventory" subtitle="Assets and consumables."
      actions={<PendingNotice apiMarker="resourcesWorkspace.inventory" />}>
      <DataTable<Row>
        rows={query.data ?? []} rowKey={(r) => Number(r.id)}
        emptyTitle="No inventory"
        emptyDescription="Awaiting the inventory backend endpoint."
        columns={[
          { key: "asset", header: "Asset" },
          { key: "qty", header: "Quantity" },
          { key: "condition", header: "Condition" },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function ResourcesIssueReturn() {
  const { role, ws, loading, permission } = useAdminPage("resources.issuereturn.view");
  const query = useQuery({
    queryKey: ["resources-issuereturn", ws?.institutionId],
    queryFn: () => resourcesWorkspace.issueReturn(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Issue & return" subtitle="Asset issue and return register."
      actions={<PendingNotice apiMarker="resourcesWorkspace.issueReturn" />}>
      <DataTable<Row>
        rows={query.data ?? []} rowKey={(r) => Number(r.id)}
        emptyTitle="No issues"
        emptyDescription="Awaiting the issue/return backend endpoint."
        columns={[
          { key: "asset", header: "Asset" },
          { key: "issued_to", header: "Issued to" },
          { key: "returned", header: "Returned", render: (r) => <StatusBadge status={r.returned ? "done" : "open"} label={r.returned ? "returned" : "out"} /> },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function ResourcesProcurement() {
  const { role, ws, loading, permission } = useAdminPage("resources.procurement.view");
  const query = useQuery({
    queryKey: ["resources-procurement", ws?.institutionId],
    queryFn: () => resourcesWorkspace.procurement(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Procurement" subtitle="Purchase requests and vendor quotes."
      actions={<PendingNotice apiMarker="resourcesWorkspace.procurement" />}>
      <DataTable<Row>
        rows={query.data ?? []} rowKey={(r) => Number(r.id)}
        emptyTitle="No procurement requests"
        emptyDescription="Awaiting the procurement backend endpoint."
        columns={[
          { key: "item", header: "Item" },
          { key: "vendor", header: "Vendor" },
          { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status ?? "")} /> },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

// --------------------------- ADMINISTRATION --------------------------------

export function AdministrationSettings() {
  const { role, ws, loading, permission } = useAdminPage("administration.campussettings.view");
  const query = useQuery({
    queryKey: ["admin-branding", ws?.institutionId],
    queryFn: () => administrationWorkspace.branding(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Campus settings" subtitle="Campus profile, academic year and notification templates.">
      <pre className="overflow-x-auto rounded-lg border border-ink-900/10 bg-white p-4 text-xs text-ink-700">
        {JSON.stringify(query.data ?? { message: "Loading…" }, null, 2)}
      </pre>
    </WorkspaceFrame>
  );
}

export function AdministrationPlanUsage() {
  const { role, ws, loading, permission } = useAdminPage("administration.plan.manage");
  const query = useQuery({
    queryKey: ["admin-billing", ws?.institutionId],
    queryFn: () => administrationWorkspace.billingStatus(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Plan & usage" subtitle="Subscription plan and campus usage (Superadmin).">
      <pre className="overflow-x-auto rounded-lg border border-ink-900/10 bg-white p-4 text-xs text-ink-700">
        {JSON.stringify(query.data ?? { message: "Loading…" }, null, 2)}
      </pre>
    </WorkspaceFrame>
  );
}

export function AdministrationTrustIntegrations() {
  const { role, ws, loading, permission } = useAdminPage("administration.trust.manage");
  const query = useQuery({
    queryKey: ["admin-control-plane", ws?.institutionId],
    queryFn: () => administrationWorkspace.controlPlane(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Trust & integrations" subtitle="Domains, integrations, retention and privacy (Superadmin).">
      <pre className="overflow-x-auto rounded-lg border border-ink-900/10 bg-white p-4 text-xs text-ink-700">
        {JSON.stringify(query.data ?? { message: "Loading…" }, null, 2)}
      </pre>
    </WorkspaceFrame>
  );
}

export function AdministrationRoleMatrix() {
  const { role, ws, loading, permission } = useAdminPage("administration.rolematrix.manage");
  const rows = Object.entries(ROLE_PERMISSIONS).map(([key, perms]) => ({
    role: key,
    label: (CAMPUS_ROLE_LABELS as Record<string, string>)[key] ?? key,
    count: perms.length,
    sample: perms.slice(0, 3).join(", "),
  }));
  void ws;
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Role matrix" subtitle="The live permission matrix (Superadmin only).">
      <DataTable<Row>
        rows={rows} rowKey={(r) => String(r.role)}
        searchKeys={["label"]}
        searchPlaceholder="Search roles…"
        emptyTitle="No roles"
        columns={[
          { key: "label", header: "Role" },
          { key: "count", header: "Permission keys" },
          { key: "sample", header: "Sample", render: (r) => <span className="font-mono text-xs">{String(r.sample)}</span> },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function AdministrationAuditLogs() {
  const { role, ws, loading, permission } = useAdminPage("administration.auditlogs.view");
  const query = useQuery({
    queryKey: ["admin-auditlogs", ws?.institutionId],
    queryFn: () => administrationWorkspace.auditLogs(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Audit logs" subtitle="Every campus administrative action (Superadmin only)."
      actions={<PendingNotice apiMarker="administrationWorkspace.auditLogs" />}>
      <DataTable<Row>
        rows={query.data ?? []} rowKey={(r) => Number(r.id)}
        emptyTitle="No audit entries"
        emptyDescription="Awaiting the audit-log backend endpoint."
        columns={[
          { key: "actor", header: "Actor" },
          { key: "action", header: "Action" },
          { key: "at", header: "When" },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}
