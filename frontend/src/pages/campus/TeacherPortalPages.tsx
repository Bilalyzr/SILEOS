/**
 * Teacher portal sub-pages (Phase TC1): /teacher/{dashboard, academics, courses,
 * batches, exams, progress, resources, profile}. Scoped to the signed-in
 * teacher — the backend narrows every call to their batches/courses.
 */

import { usePermission } from "@/auth/rbac/usePermission";
import type { Row } from "./AdminShared";
import { WorkspaceFrame, useWorkspace, PendingBackendNotice } from "./workspace-helpers";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { TeacherDashboard } from "@/pages/teacher/components/dashboard/TeacherDashboard";
import { TeacherCourses as TeacherCoursesWorkspace } from "@/pages/teacher/components/courses/TeacherCourses";
import { TeacherBatches as TeacherBatchesWorkspace } from "@/pages/teacher/components/batches/TeacherBatches";
import { TeacherExams as TeacherExamsWorkspace } from "@/pages/teacher/components/exams/TeacherExams";
import { TeacherProgress as TeacherProgressWorkspace } from "@/pages/teacher/components/progress/TeacherProgress";
import { TeacherResources as TeacherResourcesWorkspace } from "@/pages/teacher/components/resources/TeacherResources";
import { TeacherProfile as TeacherProfileWorkspace } from "@/pages/teacher/components/profile/TeacherProfile";

function useTeacherPage(permission: Parameters<ReturnType<typeof usePermission>["can"]>[0]) {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  return { role, ws, loading, permission };
}

export function TeacherDashboardPage() {
  return <TeacherDashboard />;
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
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="My courses" subtitle="Assigned courses, syllabus progress, study materials and assignment grading.">
      <TeacherCoursesWorkspace />
    </WorkspaceFrame>
  );
}

export function TeacherBatches() {
  const { role, ws, loading, permission } = useTeacherPage("batches.students.view");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="My batches" subtitle="Your batches, student roster with attendance and scores, and class notices.">
      <TeacherBatchesWorkspace />
    </WorkspaceFrame>
  );
}

export function TeacherExams() {
  const { role, ws, loading, permission } = useTeacherPage("exams.marks.enter");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Exams & marks" subtitle="Marks entry, exam schedule and invigilation duty, and re-evaluation requests.">
      <TeacherExamsWorkspace />
    </WorkspaceFrame>
  );
}

export function TeacherProgress() {
  const { role, ws, loading, permission } = useTeacherPage("progress.mentees.view");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Student progress" subtitle="Score and attendance trends, at-risk students and mentor interventions.">
      <TeacherProgressWorkspace />
    </WorkspaceFrame>
  );
}

export function TeacherResources() {
  const { role, ws, loading, permission } = useTeacherPage("resources.bookings.view");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Bookings & library" subtitle="Book labs and rooms, and manage your library loans and reservations.">
      <TeacherResourcesWorkspace />
    </WorkspaceFrame>
  );
}

export function TeacherProfile() {
  const { role, ws, loading, permission } = useTeacherPage("staff.leave.view");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="My profile & leave" subtitle="Your profile, workload, leave balances and substitute handover.">
      <TeacherProfileWorkspace />
    </WorkspaceFrame>
  );
}
