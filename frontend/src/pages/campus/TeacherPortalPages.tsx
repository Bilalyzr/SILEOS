/**
 * Teacher portal sub-pages (Phase 5): /teacher/{dashboard, academics, courses,
 * batches, exams, progress, resources, profile}. Scoped to the signed-in
 * teacher — the backend narrows every call to their batches/courses.
 */

import { useQuery } from "@tanstack/react-query";
import { usePermission } from "@/auth/rbac/usePermission";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { Button } from "@/components/ui/button";
import type { Row } from "./AdminShared";
import { WorkspaceFrame, useWorkspace, PendingBackendNotice } from "./workspace-helpers";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { api } from "@/api/axios";

function useTeacherPage(permission: Parameters<ReturnType<typeof usePermission>["can"]>[0]) {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  return { role, ws, loading, permission };
}

const teacherCourses = (iid: number) =>
  api.get<Record<string, unknown>[]>(`/institutions/${iid}/learning-courses`).then((r) => r.data);
const teacherExams = (iid: number) =>
  api.get<Record<string, unknown>[]>(`/institutions/${iid}/exams`).then((r) => r.data);
const teacherOverview = (iid: number) =>
  api.get<Record<string, unknown>>(`/institutions/${iid}`).then((r) => r.data);

export function TeacherDashboard() {
  const { role, ws, loading, permission } = useTeacherPage("academics.timetable.view");
  const today = useQuery({
    queryKey: ["teacher-today", ws?.institutionId],
    queryFn: () => api.get(`/institutions/${ws!.institutionId}/today`).then((r) => r.data),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="My teaching day" subtitle="Today's classes, actions and notices — scoped to your batches.">
      <pre className="overflow-x-auto rounded-lg border border-ink-900/10 bg-white p-4 text-xs text-ink-700">
        {JSON.stringify(today.data ?? { message: "Loading…" }, null, 2)}
      </pre>
    </WorkspaceFrame>
  );
}

export function TeacherAcademics() {
  const { role, ws, loading, permission } = useTeacherPage("academics.attendance.mark");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Academics" subtitle="Today's timetable, class attendance for your batches and the lecture log."
      actions={<PendingBackendNotice apiMarker="timetable/lecture-log — batch attendance lives in Today → Attendance today" />}>
      <DataTable<Row> rows={[]} rowKey={(r) => Number(r.id)}
        emptyTitle="No timetable published"
        emptyDescription="Awaiting the timetable backend endpoint."
        columns={[
          { key: "slot", header: "Slot" },
          { key: "batch", header: "Batch" },
          { key: "room", header: "Room" },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function TeacherCourses() {
  const { role, ws, loading, permission } = useTeacherPage("courses.courses.view");
  const query = useQuery({
    queryKey: ["teacher-courses", ws?.institutionId],
    queryFn: () => teacherCourses(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="My courses" subtitle="Assigned courses, syllabus progress and study materials.">
      <DataTable<Row>
        rows={query.data ?? []} loading={query.isLoading}
        rowKey={(r) => Number(r.id)}
        searchKeys={["title", "name"]}
        searchPlaceholder="Search courses…"
        exportCsv={{ filename: `my-courses-${ws?.institutionId ?? "campus"}` }}
        emptyTitle="No assigned courses"
        columns={[
          { key: "title", header: "Course", render: (r) => String(r.title ?? r.name ?? "—") },
          { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status ?? "draft")} /> },
          {
            key: "materials", header: "",
            render: () => (
              <PermissionGate permission="courses.materials.manage">
                <Button size="sm" variant="outline">Upload material</Button>
              </PermissionGate>
            ),
          },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function TeacherBatches() {
  const { role, ws, loading, permission } = useTeacherPage("batches.students.view");
  const query = useQuery({
    queryKey: ["teacher-overview", ws?.institutionId],
    queryFn: () => teacherOverview(ws!.institutionId),
    enabled: !!ws,
  });
  const students = ((query.data?.members ?? []) as Row[]).filter((m) => m.role === "student");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="My batches" subtitle="Assigned batches and the read-only student directory with mentor notes."
      actions={<PendingBackendNotice apiMarker="mentor notes — backend pending" />}>
      <DataTable<Row>
        rows={students} loading={query.isLoading}
        rowKey={(r) => Number(r.id)}
        searchKeys={["name", "email"]}
        searchPlaceholder="Search students…"
        filters={[
          {
            key: "status", label: "Status",
            options: [
              { label: "Active", value: "active" },
              { label: "Suspended", value: "suspended" },
            ],
            predicate: (row, value) => String(row.status ?? "").toLowerCase().includes(value),
          },
        ]}
        exportCsv={{ filename: `my-students-${ws?.institutionId ?? "campus"}` }}
        emptyTitle="No students"
        columns={[
          { key: "name", header: "Student" },
          { key: "email", header: "Email" },
          { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status ?? "")} /> },
          {
            key: "note", header: "",
            render: () => (
              <PermissionGate permission="progress.comments.edit">
                <Button size="sm" variant="outline">Mentor note</Button>
              </PermissionGate>
            ),
          },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function TeacherExams() {
  const { role, ws, loading, permission } = useTeacherPage("exams.marks.enter");
  const query = useQuery({
    queryKey: ["teacher-exams", ws?.institutionId],
    queryFn: () => teacherExams(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Exams & marks" subtitle="Exam schedule, invigilation duties and the marks entry grid for your courses.">
      <DataTable<Row>
        rows={query.data ?? []} loading={query.isLoading}
        rowKey={(r) => Number(r.id)}
        searchKeys={["title", "name"]}
        searchPlaceholder="Search exams…"
        filters={[
          {
            key: "status", label: "Status",
            options: [
              { label: "Draft", value: "draft" },
              { label: "Published", value: "published" },
              { label: "Completed", value: "completed" },
            ],
            predicate: (row, value) => String(row.status ?? "").toLowerCase().includes(value),
          },
        ]}
        exportCsv={{ filename: `exams-marks-${ws?.institutionId ?? "campus"}` }}
        emptyTitle="No exams"
        columns={[
          { key: "title", header: "Exam", render: (r) => String(r.title ?? r.name ?? "—") },
          { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status ?? "draft")} /> },
          {
            key: "marks", header: "",
            render: () => (
              <PermissionGate permission="exams.marks.enter">
                <Button size="sm" variant="outline">Enter marks</Button>
              </PermissionGate>
            ),
          },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function TeacherProgress() {
  const { role, ws, loading, permission } = useTeacherPage("progress.mentees.view");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Mentee progress" subtitle="Mentee performance view and at-risk intervention notes."
      actions={<PendingBackendNotice apiMarker="mentee aggregation — report cards live in Today → Assessments today" />}>
      <DataTable<Row> rows={[]} rowKey={(r) => Number(r.id)}
        emptyTitle="No mentees"
        emptyDescription="Awaiting the mentee aggregation backend endpoint."
        columns={[
          { key: "mentee", header: "Mentee" },
          { key: "average", header: "Average" },
          { key: "risk", header: "Risk" },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function TeacherResources() {
  const { role, ws, loading, permission } = useTeacherPage("resources.bookings.view");
  const query = useQuery({
    queryKey: ["teacher-resources", ws?.institutionId],
    queryFn: () => api.get(`/institutions/${ws!.institutionId}/resources`).then((r) => r.data),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Bookings & library" subtitle="Book labs/rooms and browse the library catalog.">
      <DataTable<Row>
        rows={query.data ?? []} loading={query.isLoading}
        rowKey={(r) => Number(r.id)}
        searchKeys={["title", "name"]}
        searchPlaceholder="Search resources…"
        emptyTitle="No resources"
        columns={[
          { key: "title", header: "Resource", render: (r) => String(r.title ?? r.name ?? "—") },
          {
            key: "book", header: "",
            render: () => (
              <PermissionGate permission="resources.bookings.manage">
                <Button size="sm" variant="outline">Book</Button>
              </PermissionGate>
            ),
          },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function TeacherProfile() {
  const { role, ws, loading, permission } = useTeacherPage("staff.leave.view");
  const query = useQuery({
    queryKey: ["teacher-leave", ws?.institutionId],
    queryFn: () => api.get(`/institutions/${ws!.institutionId}/staff/leave`).then((r) => r.data),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="My leave & workload" subtitle="Your leave requests, balances and teaching workload."
      actions={
        <PermissionGate permission="staff.leave.apply">
          <Button size="sm">Apply for leave</Button>
        </PermissionGate>
      }
    >
      <DataTable<Row>
        rows={Array.isArray(query.data) ? query.data : []} loading={query.isLoading}
        rowKey={(r) => Number(r.id)}
        emptyTitle="No leave requests"
        columns={[
          { key: "type", header: "Type" },
          { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status ?? "")} /> },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}
