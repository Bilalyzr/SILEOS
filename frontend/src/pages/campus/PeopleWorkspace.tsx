/**
 * People / Students workspace sub-pages (Phase 4): /people/{dashboard,
 * directory, attendance-conduct, documents, guardians, transfers-alumni}.
 */
import { useQuery } from "@tanstack/react-query";
import { usePermission } from "@/auth/rbac/usePermission";
import { PendingNotice } from "./AdminShared";
import type { Row } from "./AdminShared";
import { WorkspaceFrame, useWorkspace } from "./workspace-helpers";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { peopleWorkspace } from "@/api/campus-admin";
import { ChartCard, DistributionDonutChart } from "@/components/analytics";
import { Button } from "@/components/ui/button";

function useAdminPage(permission: Parameters<ReturnType<typeof usePermission>["can"]>[0]) {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  return { role, ws, loading, permission };
}

export function PeopleDashboard() {
  const { role, ws, loading, permission } = useAdminPage("people.members.view");
  const overview = useQuery({
    queryKey: ["people-overview", ws?.institutionId],
    queryFn: () => peopleWorkspace.overview(ws!.institutionId),
    enabled: !!ws,
  });
  const members = ((overview.data?.members ?? []) as Row[]);
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="People dashboard" subtitle="Students, guardians and staff at a glance.">
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-ink-900/10 bg-limestone-50 px-4 py-3">
            <p className="text-xs uppercase tracking-wider text-ink-500">Members</p>
            <p className="text-xl font-semibold text-ink-900">{members.length}</p>
          </div>
          <div className="rounded-xl border border-ink-900/10 bg-limestone-50 px-4 py-3">
            <p className="text-xs uppercase tracking-wider text-ink-500">Students</p>
            <p className="text-xl font-semibold text-ink-900">{members.filter((m) => m.role === "student").length}</p>
          </div>
          <div className="rounded-xl border border-ink-900/10 bg-limestone-50 px-4 py-3">
            <p className="text-xs uppercase tracking-wider text-ink-500">Staff</p>
            <p className="text-xl font-semibold text-ink-900">{members.filter((m) => m.role === "teacher").length}</p>
          </div>
        </div>
        <ChartCard title="Members by role" loading={overview.isLoading}
          empty={members.length === 0} emptyMessage="No members yet." height={200}>
          <DistributionDonutChart
            data={["student", "teacher", "admin", "parent"].map((r) => ({
              label: r,
              value: members.filter((m) => m.role === r).length,
            })).filter((d) => d.value > 0)}
          />
        </ChartCard>
      </div>
    </WorkspaceFrame>
  );
}

export function PeopleDirectory() {
  const { role, ws, loading, permission } = useAdminPage("people.members.view");
  const overview = useQuery({
    queryKey: ["people-overview", ws?.institutionId],
    queryFn: () => peopleWorkspace.overview(ws!.institutionId),
    enabled: !!ws,
  });
  const members = ((overview.data?.members ?? []) as Row[]);
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Student directory"
      subtitle="Every enrolled student — open a row for the profile drawer.">
      <DataTable<Row>
        rows={members}
        loading={overview.isLoading}
        rowKey={(r) => Number(r.id)}
        searchKeys={["name", "email"]}
        searchPlaceholder="Search name or email…"
        emptyTitle="No members"
        columns={[
          { key: "name", header: "Name" },
          { key: "email", header: "Email" },
          { key: "role", header: "Role", render: (r) => <StatusBadge status={String(r.role ?? "")} /> },
          { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status ?? "")} /> },
          {
            key: "profile", header: "",
            render: () => (
              <Button variant="outline" size="sm">Profile</Button>
            ),
          },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function PeopleAttendanceConduct() {
  const { role, ws, loading, permission } = useAdminPage("people.conduct.view");
  const query = useQuery({
    queryKey: ["people-conduct", ws?.institutionId],
    queryFn: () => peopleWorkspace.conduct(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Attendance & conduct"
      subtitle="Conduct records and notes for the student body."
      actions={<PendingNotice apiMarker="peopleWorkspace.conduct" />}>
      <DataTable<Row>
        rows={query.data ?? []} rowKey={(r) => Number(r.id)}
        emptyTitle="No conduct records"
        emptyDescription="Awaiting the conduct backend endpoint."
        columns={[
          { key: "student", header: "Student" },
          { key: "conduct", header: "Conduct" },
          { key: "note", header: "Note" },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function PeopleDocuments() {
  const { role, ws, loading, permission } = useAdminPage("people.documents.view");
  const query = useQuery({
    queryKey: ["people-documents", ws?.institutionId],
    queryFn: () => peopleWorkspace.documents(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Documents"
      subtitle="ID documents and verification status."
      actions={<PendingNotice apiMarker="peopleWorkspace.documents" />}>
      <DataTable<Row>
        rows={query.data ?? []} rowKey={(r) => Number(r.id)}
        emptyTitle="No documents"
        emptyDescription="Awaiting the documents backend endpoint."
        columns={[
          { key: "student", header: "Student" },
          { key: "document", header: "Document" },
          { key: "verified", header: "Verified", render: (r) => <StatusBadge status={r.verified ? "verified" : "pending"} /> },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function PeopleGuardians() {
  const { role, ws, loading, permission } = useAdminPage("people.guardians.view");
  const query = useQuery({
    queryKey: ["people-guardians", ws?.institutionId],
    queryFn: () => peopleWorkspace.guardians(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Guardians"
      subtitle="Guardian directory linked to their wards."
      actions={<PendingNotice apiMarker="peopleWorkspace.guardians" />}>
      <DataTable<Row>
        rows={query.data ?? []} rowKey={(r) => Number(r.id)}
        emptyTitle="No guardians"
        emptyDescription="Awaiting the guardians backend endpoint."
        columns={[
          { key: "guardian", header: "Guardian" },
          { key: "ward", header: "Ward" },
          { key: "phone", header: "Phone" },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function PeopleTransfersAlumni() {
  const { role, ws, loading, permission } = useAdminPage("people.transfers.view");
  const query = useQuery({
    queryKey: ["people-transfers", ws?.institutionId],
    queryFn: () => peopleWorkspace.transfers(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Transfers & alumni"
      subtitle="Transfer certificates and alumni records."
      actions={<PendingNotice apiMarker="peopleWorkspace.transfers" />}>
      <DataTable<Row>
        rows={query.data ?? []} rowKey={(r) => Number(r.id)}
        emptyTitle="No records"
        emptyDescription="Awaiting the transfers backend endpoint."
        columns={[
          { key: "student", header: "Student" },
          { key: "kind", header: "Type" },
          { key: "at", header: "Date" },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}
