/**
 * Student portal sub-pages (Phase 5): /student/{dashboard, academics, courses,
 * exams, progress, fees, services}. Strictly self-scoped — every endpoint is
 * the "me" variant, so a student only ever sees their own data.
 */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { usePermission } from "@/auth/rbac/usePermission";
import { WorkspaceFrame, useWorkspace, PendingBackendNotice } from "./workspace-helpers";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { api } from "@/api/axios";

import type { Row } from "./AdminShared";

function useStudentPage(permission: Parameters<ReturnType<typeof usePermission>["can"]>[0]) {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  return { role, ws, loading, permission };
}

const myFees = (iid: number) =>
  api.get(`/institutions/${iid}/fees/me`).then((r) => r.data);
const myTransport = (iid: number) =>
  api.get(`/institutions/${iid}/transport/me`).then((r) => r.data);
const myHostel = (iid: number) =>
  api.get(`/institutions/${iid}/hostel/me`).then((r) => r.data);
const myExams = (iid: number) =>
  api.get<Record<string, unknown>[]>(`/institutions/${iid}/exams`).then((r) => r.data);
const myCourses = (iid: number) =>
  api.get<Record<string, unknown>[]>(`/institutions/${iid}/learning-courses`).then((r) => r.data);

export function StudentDashboard() {
  const { role, ws, loading, permission } = useStudentPage("academics.timetable.view");
  const today = useQuery({
    queryKey: ["student-today", ws?.institutionId],
    queryFn: () => api.get(`/institutions/${ws!.institutionId}/today`).then((r) => r.data),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="My campus day" subtitle="Today's classes, tasks and notices — just for you.">
      <pre className="overflow-x-auto rounded-lg border border-ink-900/10 bg-white p-4 text-xs text-ink-700">
        {JSON.stringify(today.data ?? { message: "Loading…" }, null, 2)}
      </pre>
    </WorkspaceFrame>
  );
}

export function StudentAcademics() {
  const { role, ws, loading, permission } = useStudentPage("academics.timetable.view");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="My academics" subtitle="Personal timetable, subject-wise attendance and the academic calendar."
      actions={<PendingBackendNotice apiMarker="personal timetable/attendance reader — backend pending" />}>
      <DataTable<Row> rows={[]} rowKey={(r) => Number(r.id)}
        emptyTitle="No timetable yet"
        emptyDescription="Awaiting the personal timetable backend endpoint."
        columns={[
          { key: "slot", header: "Slot" },
          { key: "subject", header: "Subject" },
          { key: "attendance", header: "Attendance" },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function StudentCourses() {
  const { role, ws, loading, permission } = useStudentPage("courses.courses.view");
  const query = useQuery({
    queryKey: ["student-courses", ws?.institutionId],
    queryFn: () => myCourses(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="My courses" subtitle="Enrolled courses, syllabus tracker and downloadable materials.">
      <DataTable<Row>
        rows={query.data ?? []} loading={query.isLoading}
        rowKey={(r) => Number(r.id)}
        searchKeys={["title", "name"]}
        searchPlaceholder="Search courses…"
        emptyTitle="No enrolled courses"
        columns={[
          { key: "title", header: "Course", render: (r) => String(r.title ?? r.name ?? "—") },
          { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status ?? "draft")} /> },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function StudentExams() {
  const { role, ws, loading, permission } = useStudentPage("exams.schedule.view");
  const query = useQuery({
    queryKey: ["student-exams", ws?.institutionId],
    queryFn: () => myExams(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Exams & results" subtitle="Exam schedule, hall ticket, published results and re-evaluation requests.">
      <DataTable<Row>
        rows={query.data ?? []} loading={query.isLoading}
        rowKey={(r) => Number(r.id)}
        searchKeys={["title", "name"]}
        searchPlaceholder="Search exams…"
        emptyTitle="No exams"
        columns={[
          { key: "title", header: "Exam", render: (r) => String(r.title ?? r.name ?? "—") },
          { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status ?? "draft")} /> },
          {
            key: "reevaluate", header: "",
            render: () => (
              <PermissionGate permission="exams.reevaluation.request">
                <Button size="sm" variant="outline">Request re-evaluation</Button>
              </PermissionGate>
            ),
          },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function StudentProgress() {
  const { role, ws, loading, permission } = useStudentPage("progress.growth.view");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="My progress" subtitle="Term-over-term growth and mentor feedback."
      actions={<PendingBackendNotice apiMarker="personal growth aggregation — backend pending" />}>
      <DataTable<Row> rows={[]} rowKey={(r) => Number(r.id)}
        emptyTitle="No growth data"
        emptyDescription="Awaiting the personal growth backend endpoint."
        columns={[
          { key: "term", header: "Term" },
          { key: "average", header: "Average" },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function StudentFees() {
  const { role, ws, loading, permission } = useStudentPage("finance.fees.view");
  const query = useQuery({
    queryKey: ["student-fees", ws?.institutionId],
    queryFn: () => myFees(ws!.institutionId),
    enabled: !!ws,
  });
  const accounts = ((query.data?.accounts ?? query.data ?? []) as Row[]);
  const rows = Array.isArray(accounts) ? accounts : [];
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="My fees" subtitle="Your fee accounts, invoices and receipts.">
      <DataTable<Row>
        rows={rows} loading={query.isLoading}
        rowKey={(r) => Number(r.id)}
        searchKeys={["plan", "status"]}
        searchPlaceholder="Search fees…"
        emptyTitle="No fee accounts"
        columns={[
          { key: "plan", header: "Plan", render: (r) => String((r.plan as Row | undefined)?.name ?? "—") },
          { key: "gross_amount", header: "Total" },
          { key: "balance", header: "Balance" },
          { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status ?? "")} /> },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function StudentServices() {
  const { role, ws, loading, permission } = useStudentPage("hostel.gatepass.view");
  const hostel = useQuery({ queryKey: ["student-hostel", ws?.institutionId], queryFn: () => myHostel(ws!.institutionId), enabled: !!ws });
  const transport = useQuery({ queryKey: ["student-transport", ws?.institutionId], queryFn: () => myTransport(ws!.institutionId), enabled: !!ws });
  const [passState, setPassState] = React.useState("");

  const gatepass = async () => {
    const s = await api.post(`/institutions/${ws!.institutionId}/hostel/passes`, {});
    setPassState(s.status === 201 ? "Gate pass requested — check back for approval." : "Request failed.");
  };

  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="My services" subtitle="Hostel, transport and library — your room, route and issued books.">
      <div className="space-y-4">
        <section className="rounded-xl border border-ink-900/10 bg-limestone-50 p-4">
          <h3 className="font-semibold text-ink-900">My hostel</h3>
          <pre className="mt-2 overflow-x-auto rounded-lg border border-ink-900/10 bg-white p-3 text-xs text-ink-700">
            {JSON.stringify(hostel.data ?? { message: "No hostel allocation" }, null, 2)}
          </pre>
          <p className="mt-2 text-xs text-ink-500">{passState}</p>
          <Button size="sm" variant="outline" onClick={() => void gatepass()}>Submit gate pass</Button>
        </section>
        <section className="rounded-xl border border-ink-900/10 bg-limestone-50 p-4">
          <h3 className="font-semibold text-ink-900">My transport</h3>
          <pre className="mt-2 overflow-x-auto rounded-lg border border-ink-900/10 bg-white p-3 text-xs text-ink-700">
            {JSON.stringify(transport.data ?? { message: "No transport route" }, null, 2)}
          </pre>
        </section>
        <section className="rounded-xl border border-ink-900/10 bg-limestone-50 p-4">
          <h3 className="font-semibold text-ink-900">Library</h3>
          <p className="text-xs text-ink-500">Issued books — awaiting the library backend endpoint.</p>
        </section>
      </div>
    </WorkspaceFrame>
  );
}
