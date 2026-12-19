/**
 * Teacher portal sub-pages (Phase TC1): /teacher/{dashboard, academics, courses,
 * batches, exams, progress, resources, profile}. Scoped to the signed-in
 * teacher — the backend narrows every call to their batches/courses.
 */

import { usePermission } from "@/auth/rbac/usePermission";
import { WorkspaceFrame, useWorkspace } from "./workspace-helpers";
import { TeacherDashboard } from "@/pages/teacher/components/dashboard/TeacherDashboard";
import { TeacherAcademics as TeacherAcademicsWorkspace } from "@/pages/teacher/components/academics/TeacherAcademics";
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
  return <TeacherAcademicsWorkspace />;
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
