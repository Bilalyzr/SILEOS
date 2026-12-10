/**
 * Batches and Staff workspace sub-pages (Phase 4): /batches/{dashboard, active,
 * allocation, mentors, sectioning, promotions} and /staff/{dashboard,
 * directory, roles-access, attendance-leave, workload, payroll-info}.
 */
import { useQuery } from "@tanstack/react-query";
import { usePermission } from "@/auth/rbac/usePermission";
import { PendingNotice } from "./AdminShared";
import type { Row } from "./AdminShared";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { Button } from "@/components/ui/button";
import { WorkspaceFrame, useWorkspace } from "./workspace-helpers";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { batchesWorkspace, staffWorkspace } from "@/api/campus-admin";
import { ChartCard, FunnelBarChart } from "@/components/analytics";
import { ROLE_PERMISSIONS } from "@/config/permissions";
import { CAMPUS_ROLE_LABELS } from "@/config/roles";

function useAdminPage(permission: Parameters<ReturnType<typeof usePermission>["can"]>[0]) {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  return { role, ws, loading, permission };
}

// ----------------------------- BATCHES -------------------------------------

export function BatchesDashboard() {
  const { role, ws, loading, permission } = useAdminPage("batches.batches.view");
  const overview = useQuery({
    queryKey: ["people-overview", ws?.institutionId],
    queryFn: () => import("@/api/campus-admin").then((m) => m.peopleWorkspace.overview(ws!.institutionId)),
    enabled: !!ws,
  });
  const batches = ((overview.data?.batches ?? []) as Row[]);
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Batches dashboard" subtitle="Every batch, its students and courses at a glance.">
      <div className="space-y-3">
        <div className="rounded-xl border border-ink-900/10 bg-limestone-50 px-4 py-3">
          <p className="text-xs uppercase tracking-wider text-ink-500">Active batches</p>
          <p className="text-xl font-semibold text-ink-900">{batches.length}</p>
        </div>
        <ChartCard title="Students per batch" loading={overview.isLoading} empty={batches.length === 0}
          emptyMessage="No batches yet." height={200}>
          <FunnelBarChart
            data={batches.map((b) => ({ label: String(b.name ?? "—"), value: Number(b.student_count ?? 0) }))}
          />
        </ChartCard>
      </div>
    </WorkspaceFrame>
  );
}

export function BatchesActive() {
  const { role, ws, loading, permission } = useAdminPage("batches.batches.view");
  const overview = useQuery({
    queryKey: ["people-overview", ws?.institutionId],
    queryFn: () => import("@/api/campus-admin").then((m) => m.peopleWorkspace.overview(ws!.institutionId)),
    enabled: !!ws,
  });
  const batches = ((overview.data?.batches ?? []) as Row[]);
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Active batches" subtitle="All running batches with strength and courses.">
      <DataTable<Row>
        rows={batches} loading={overview.isLoading}
        rowKey={(r) => Number(r.id)}
        searchKeys={["name"]}
        searchPlaceholder="Search batches…"
        emptyTitle="No batches"
        columns={[
          { key: "name", header: "Batch" },
          { key: "student_count", header: "Students" },
          { key: "department", header: "Department" },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function BatchesAllocation() {
  const { role, ws, loading, permission } = useAdminPage("batches.students.assign");
  const overview = useQuery({
    queryKey: ["people-overview", ws?.institutionId],
    queryFn: () => import("@/api/campus-admin").then((m) => m.peopleWorkspace.overview(ws!.institutionId)),
    enabled: !!ws,
  });
  const students = ((overview.data?.members ?? []) as Row[]).filter((m) => m.role === "student");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Student allocation"
      subtitle="Assign students to batches (Manage gate applies the action)."
      actions={
        <PermissionGate permission="batches.students.assign">
          <Button size="sm">Assign students</Button>
        </PermissionGate>
      }>
      <DataTable<Row>
        rows={students} loading={overview.isLoading}
        rowKey={(r) => Number(r.id)}
        searchKeys={["name", "email"]}
        searchPlaceholder="Search students…"
        emptyTitle="No students"
        columns={[
          { key: "name", header: "Student" },
          { key: "email", header: "Email" },
          { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status ?? "")} /> },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

// ----------------------- BATCHES: TODO(api) pages --------------------------

export function BatchesMentors() {
  const { role, ws, loading, permission } = useAdminPage("batches.mentors.view");
  const query = useQuery({
    queryKey: ["batches-mentors", ws?.institutionId],
    queryFn: () => batchesWorkspace.mentors(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Mentors" subtitle="Mentor assignments per batch."
      actions={<PendingNotice apiMarker="batchesWorkspace.mentors" />}>
      <DataTable<Row>
        rows={query.data ?? []} rowKey={(r) => Number(r.id)}
        emptyTitle="No mentors assigned"
        emptyDescription="Awaiting the mentors backend endpoint."
        columns={[
          { key: "batch", header: "Batch" },
          { key: "mentor", header: "Mentor" },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function BatchesSectioning() {
  const { role, ws, loading, permission } = useAdminPage("batches.sectioning.view");
  const query = useQuery({
    queryKey: ["batches-sectioning", ws?.institutionId],
    queryFn: () => batchesWorkspace.sectioning(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Sectioning" subtitle="Split batches into sections."
      actions={<PendingNotice apiMarker="batchesWorkspace.sectioning" />}>
      <DataTable<Row>
        rows={query.data ?? []} rowKey={(r) => Number(r.id)}
        emptyTitle="No sections"
        emptyDescription="Awaiting the sectioning backend endpoint."
        columns={[
          { key: "batch", header: "Batch" },
          { key: "section", header: "Section" },
          { key: "students", header: "Students" },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function BatchesPromotions() {
  const { role, ws, loading, permission } = useAdminPage("batches.promotions.view");
  const query = useQuery({
    queryKey: ["batches-promotions", ws?.institutionId],
    queryFn: () => batchesWorkspace.promotions(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Promotions" subtitle="End-of-year batch promotions."
      actions={<PendingNotice apiMarker="batchesWorkspace.promotions" />}>
      <DataTable<Row>
        rows={query.data ?? []} rowKey={(r) => Number(r.id)}
        emptyTitle="No promotions"
        emptyDescription="Awaiting the promotions backend endpoint."
        columns={[
          { key: "batch", header: "From batch" },
          { key: "to_batch", header: "To batch" },
          { key: "students", header: "Students" },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

// ----------------------------- STAFF ---------------------------------------

export function StaffDashboard() {
  const { role, ws, loading, permission } = useAdminPage("staff.leave.view");
  const report = useQuery({
    queryKey: ["staff-leave-report", ws?.institutionId],
    queryFn: () => staffWorkspace.leaveReport(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Staff dashboard" subtitle="Leave, attendance and workload overview.">
      <pre className="overflow-x-auto rounded-lg border border-ink-900/10 bg-white p-4 text-xs text-ink-700">
        {JSON.stringify(report.data ?? { message: "Loading…" }, null, 2)}
      </pre>
    </WorkspaceFrame>
  );
}

export function StaffDirectory() {
  const { role, ws, loading, permission } = useAdminPage("staff.directory.view");
  const overview = useQuery({
    queryKey: ["people-overview", ws?.institutionId],
    queryFn: () => import("@/api/campus-admin").then((m) => m.peopleWorkspace.overview(ws!.institutionId)),
    enabled: !!ws,
  });
  const staff = ((overview.data?.members ?? []) as Row[]).filter((m) => m.role === "teacher");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Staff directory" subtitle="Teaching and administrative staff.">
      <DataTable<Row>
        rows={staff} loading={overview.isLoading}
        rowKey={(r) => Number(r.id)}
        searchKeys={["name", "email"]}
        searchPlaceholder="Search staff…"
        emptyTitle="No staff"
        columns={[
          { key: "name", header: "Name" },
          { key: "email", header: "Email" },
          { key: "role", header: "Role", render: (r) => <StatusBadge status={String(r.role ?? "")} /> },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function StaffRolesAccess() {
  const { role, ws, loading, permission } = useAdminPage("staff.roles.manage");
  const rows = Object.entries(ROLE_PERMISSIONS).map(([key, perms]) => ({
    role: key,
    label: CAMPUS_ROLE_LABELS[key as keyof typeof CAMPUS_ROLE_LABELS] ?? key,
    count: perms.length,
    perms,
  }));
  void ws;
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Roles & access"
      subtitle="The live permission matrix from config/permissions.ts (Superadmin only).">
      <DataTable<Row>
        rows={rows} rowKey={(r) => String(r.role)}
        searchKeys={["label"]}
        searchPlaceholder="Search roles…"
        emptyTitle="No roles"
        columns={[
          { key: "label", header: "Role" },
          { key: "count", header: "Permission keys" },
          {
            key: "perms", header: "Sample",
            render: (r) => <span className="font-mono text-xs">{(r.perms as string[]).slice(0, 3).join(", ")}…</span>,
          },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function StaffAttendanceLeave() {
  const { role, ws, loading, permission } = useAdminPage("staff.leave.view");
  const query = useQuery({
    queryKey: ["staff-leave-list", ws?.institutionId],
    queryFn: () => staffWorkspace.leaveReport(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Attendance & leave" subtitle="Leave requests and approvals.">
      <pre className="overflow-x-auto rounded-lg border border-ink-900/10 bg-white p-4 text-xs text-ink-700">
        {JSON.stringify(query.data ?? { message: "Loading…" }, null, 2)}
      </pre>
    </WorkspaceFrame>
  );
}

export function StaffWorkload() {
  const { role, ws, loading, permission } = useAdminPage("staff.workload.view");
  const query = useQuery({
    queryKey: ["staff-workload", ws?.institutionId],
    queryFn: () => staffWorkspace.workload(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Workload" subtitle="Teaching periods and batch load per teacher."
      actions={<PendingNotice apiMarker="staffWorkspace.workload" />}>
      <DataTable<Row>
        rows={query.data ?? []} rowKey={(r) => Number(r.id)}
        emptyTitle="No workload data"
        emptyDescription="Awaiting the workload backend endpoint."
        columns={[
          { key: "teacher", header: "Teacher" },
          { key: "periods", header: "Periods / week" },
          { key: "batches", header: "Batches" },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function StaffPayrollInfo() {
  const { role, ws, loading, permission } = useAdminPage("staff.payroll.view");
  const query = useQuery({
    queryKey: ["staff-payroll", ws?.institutionId],
    queryFn: () => staffWorkspace.payroll(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Payroll info" subtitle="Payroll cycles and status (informational)."
      actions={<PendingNotice apiMarker="staffWorkspace.payroll" />}>
      <DataTable<Row>
        rows={query.data ?? []} rowKey={(r) => Number(r.id)}
        emptyTitle="No payroll data"
        emptyDescription="Awaiting the payroll backend endpoint."
        columns={[
          { key: "name", header: "Staff" },
          { key: "cycle", header: "Cycle" },
          { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status ?? "")} /> },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}
