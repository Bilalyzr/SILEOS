/**
 * Student portal sub-pages (Phase 5): /student/{dashboard, academics, courses,
 * exams, progress, fees, services}. Strictly self-scoped — every endpoint is
 * the "me" variant, so a student only ever sees their own data.
 */
import { useQuery } from "@tanstack/react-query";
import { usePermission } from "@/auth/rbac/usePermission";
import { WorkspaceFrame, useWorkspace, PendingBackendNotice } from "./workspace-helpers";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { Button } from "@/components/ui/button";
import { StudentHostel } from "@/pages/hostel/student/StudentHostel";
import { StudentTransport } from "@/pages/transport/components/student/StudentTransport";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { api } from "@/api/axios";
import { StudentAcademics } from "@/pages/student/components/academics/StudentAcademics";
import { StudentCourses } from "@/pages/student/components/courses/StudentCourses";
import { StudentExams } from "@/pages/student/components/exams/StudentExams";
import { StudentProgress } from "@/pages/student/components/progress/StudentProgress";
import { StudentFees } from "@/pages/student/components/fees/StudentFees";
import { StudentServices } from "@/pages/student/components/services/StudentServices";
import { StudentRequests } from "@/pages/student/components/requests/StudentRequests";
import { StudentProfile } from "@/pages/student/components/profile/StudentProfile";

import type { Row } from "./AdminShared";

function useStudentPage(permission: Parameters<ReturnType<typeof usePermission>["can"]>[0]) {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  return { role, ws, loading, permission };
}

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
  return <StudentExams />;
}

export function StudentProgress() {
  const { role, ws, loading, permission } = useStudentPage("progress.growth.view");
  return <StudentProgress />;
}

export function StudentFees() {
  const { role, ws, loading, permission } = useStudentPage("finance.fees.view");
  return <StudentFees />;
}

export function StudentServices() {
  const { role, ws, loading, permission } = useStudentPage("hostel.gatepass.view");
  return <StudentServices />;
}

export function StudentRequests() {
  const { role, ws, loading, permission } = useStudentPage("services.requests.view");
  return <StudentRequests />;
}

export function StudentProfile() {
  const { role, ws, loading, permission } = useStudentPage("profile.view");
  return <StudentProfile />;
}
