/**
 * Admissions workspace sub-pages (Phase 4): /admissions/{dashboard, inquiries,
 * applications, interviews, enrollment, settings}.
 */
import { useQuery } from "@tanstack/react-query";
import { usePermission } from "@/auth/rbac/usePermission";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { WorkspaceFrame, useWorkspace } from "./workspace-helpers";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { admissionsWorkspace } from "@/api/campus-admin";
import { Button } from "@/components/ui/button";
import type { Row } from "./AdminShared";
import { PendingNotice } from "./AdminShared";

export function useAdminPage(permission: Parameters<ReturnType<typeof usePermission>["can"]>[0]) {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  return { role, ws, loading, permission };
}

/** Applications table with stage actions gated by PermissionGate. */
function ApplicationsTable({ institutionId }: { institutionId: number }) {
  const query = useQuery({
    queryKey: ["admissions-applications", institutionId],
    queryFn: () => admissionsWorkspace.applications(institutionId),
  });
  const columns: DataTableColumn<Row>[] = [
    { key: "name", header: "Applicant", render: (r) => String(r.name ?? r.full_name ?? r.applicant ?? "—") },
    { key: "program", header: "Program", render: (r) => String(r.program ?? "—") },
    { key: "stage", header: "Stage", render: (r) => <StatusBadge status={String(r.stage ?? r.status ?? "")} /> },
    {
      key: "actions", header: "",
      render: () => {
        return (
          <div className="flex gap-1">
            <PermissionGate permission="admissions.applications.edit">
              <Button size="sm" variant="outline">Verify</Button>
            </PermissionGate>
            <PermissionGate permission="admissions.applications.edit">
              <Button size="sm" variant="outline">Approve</Button>
            </PermissionGate>
            <PermissionGate permission="admissions.applications.edit">
              <Button size="sm" variant="outline">Reject</Button>
            </PermissionGate>
          </div>
        );
      },
    },
  ];
  return (
    <DataTable<Row>
      rows={query.data ?? []}
      loading={query.isLoading}
      rowKey={(r) => Number(r.id)}
      searchKeys={["name", "program", "stage"]}
      searchPlaceholder="Search applications…"
      emptyTitle="No applications"
      columns={columns}
    />
  );
}

export function AdmissionsDashboard() {
  const { role, ws, loading, permission } = useAdminPage("admissions.applications.view");
  const summary = useQuery({
    queryKey: ["admissions-summary", ws?.institutionId],
    queryFn: () => admissionsWorkspace.summary(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Admissions dashboard" subtitle="Applications, programs and enrollment at a glance.">
      <pre className="overflow-x-auto rounded-lg border border-ink-900/10 bg-white p-4 text-xs text-ink-700">
        {JSON.stringify(summary.data ?? { message: "Loading…" }, null, 2)}
      </pre>
    </WorkspaceFrame>
  );
}

export function AdmissionsInquiries() {
  const { role, ws, loading, permission } = useAdminPage("admissions.inquiries.view");
  const query = useQuery({
    queryKey: ["admissions-inquiries", ws?.institutionId],
    queryFn: () => admissionsWorkspace.inquiries(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Inquiries" subtitle="Prospective student inquiry log."
      actions={<PendingNotice apiMarker="admissionsWorkspace.inquiries" />}>
      <DataTable<Row>
        rows={query.data ?? []} rowKey={(r) => Number(r.id)}
        emptyTitle="No inquiries" emptyDescription="Awaiting the inquiries backend endpoint."
        columns={[
          { key: "contact", header: "Contact" },
          { key: "program", header: "Program" },
          { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status ?? "")} /> },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function AdmissionsApplications() {
  const { role, ws, loading, permission } = useAdminPage("admissions.applications.view");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Applications" subtitle="Verify, approve or reject admission applications.">
      {ws ? <ApplicationsTable institutionId={ws.institutionId} /> : null}
    </WorkspaceFrame>
  );
}

export function AdmissionsInterviews() {
  const { role, ws, loading, permission } = useAdminPage("admissions.interviews.view");
  const query = useQuery({
    queryKey: ["admissions-interviews", ws?.institutionId],
    queryFn: () => admissionsWorkspace.interviews(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Interviews" subtitle="Interview schedule and panels."
      actions={<PendingNotice apiMarker="admissionsWorkspace.interviews" />}>
      <DataTable<Row>
        rows={query.data ?? []} rowKey={(r) => Number(r.id)}
        emptyTitle="No interviews scheduled"
        emptyDescription="Awaiting the interviews backend endpoint."
        columns={[
          { key: "applicant", header: "Applicant" },
          { key: "at", header: "When" },
          { key: "panel", header: "Panel" },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function AdmissionsEnrollment() {
  const { role, ws, loading, permission } = useAdminPage("admissions.enrollment.view");
  const query = useQuery({
    queryKey: ["admissions-learners", ws?.institutionId],
    queryFn: () => admissionsWorkspace.learners(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Enrollment" subtitle="Seat confirmation and batch assignment for admitted learners.">
      <DataTable<Row>
        rows={query.data ?? []} rowKey={(r) => Number(r.id)}
        searchKeys={["name"]}
        searchPlaceholder="Search learners…"
        emptyTitle="No enrolled learners"
        columns={[
          { key: "name", header: "Learner" },
          {
            key: "assign", header: "",
            render: () => (
              <PermissionGate permission="admissions.enrollment.manage">
                <Button size="sm" variant="outline">Assign seat & batch</Button>
              </PermissionGate>
            ),
          },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function AdmissionsSettings() {
  const { role, ws, loading, permission } = useAdminPage("admissions.settings.view");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Admissions settings" subtitle="Programs, intakes and admission workflow configuration.">
      <PendingNotice apiMarker="admissionsWorkspace.settings" />
    </WorkspaceFrame>
  );
}
