/**
 * Phase 5 academic workspaces: /courses/*, /academics/*, /exams/*,
 * /progress/* (Superadmin + admin; teachers/students see scoped portal
 * equivalents). Wired to the existing learning/academics/exams endpoints;
 * analytics-specific pages carry TODO(api) adapters.
 */
import { useQuery } from "@tanstack/react-query";
import { usePermission } from "@/auth/rbac/usePermission";
import { WorkspaceFrame, useWorkspace } from "./workspace-helpers";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { ChartCard, DistributionDonutChart } from "@/components/analytics";
import { PendingNotice } from "./AdminShared";
import type { Row } from "./AdminShared";
import { api } from "@/api/axios";

function useAdminPage(permission: Parameters<ReturnType<typeof usePermission>["can"]>[0]) {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  return { role, ws, loading, permission };
}

const courses = (iid: number) =>
  api.get<Record<string, unknown>[]>(`/institutions/${iid}/learning-courses`).then((r) => r.data);
const exams = (iid: number) =>
  api.get<Record<string, unknown>[]>(`/institutions/${iid}/exams`).then((r) => r.data);
const academics = (iid: number) =>
  api.get<Record<string, unknown>>(`/institutions/${iid}/academics`).then((r) => r.data);

// ----------------------------- COURSES --------------------------------------

export function CoursesDashboard() {
  const { role, ws, loading, permission } = useAdminPage("courses.courses.view");
  const query = useQuery({ queryKey: ["aca-courses", ws?.institutionId], queryFn: () => courses(ws!.institutionId), enabled: !!ws });
  const items = query.data ?? [];
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Courses dashboard" subtitle="Catalog, curriculum and faculty at a glance.">
      <div className="rounded-xl border border-ink-900/10 bg-limestone-50 px-4 py-3">
        <p className="text-xs uppercase tracking-wider text-ink-500">Courses</p>
        <p className="text-xl font-semibold text-ink-900">{items.length}</p>
      </div>
    </WorkspaceFrame>
  );
}

function coursesColumns(): DataTableColumn<Row>[] {
  return [
    { key: "title", header: "Course", render: (r) => String(r.title ?? r.name ?? "—") },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status ?? "draft")} /> },
    { key: "lessons", header: "Lessons", render: (r) => String((r.lessons as unknown[] | undefined)?.length ?? "—") },
  ];
}

export function CoursesCatalog() {
  const { role, ws, loading, permission } = useAdminPage("courses.catalog.view");
  const query = useQuery({ queryKey: ["aca-courses", ws?.institutionId], queryFn: () => courses(ws!.institutionId), enabled: !!ws });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Course catalog" subtitle="Every course run by the campus.">
      <DataTable<Row> rows={query.data ?? []} loading={query.isLoading} rowKey={(r) => Number(r.id)}
        searchKeys={["title", "name"]} searchPlaceholder="Search courses…"
        emptyTitle="No courses" columns={coursesColumns()} />
    </WorkspaceFrame>
  );
}

export function CoursesSyllabus() {
  const { role, ws, loading, permission } = useAdminPage("courses.syllabus.view");
  const query = useQuery({ queryKey: ["aca-courses", ws?.institutionId], queryFn: () => courses(ws!.institutionId), enabled: !!ws });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Syllabus & curriculum" subtitle="Per-course syllabus and progress.">
      <DataTable<Row> rows={query.data ?? []} loading={query.isLoading} rowKey={(r) => Number(r.id)}
        searchKeys={["title", "name"]} searchPlaceholder="Search courses…"
        emptyTitle="No courses" columns={coursesColumns()} />
    </WorkspaceFrame>
  );
}

export function CoursesFacultyMapping() {
  const { role, ws, loading, permission } = useAdminPage("courses.faculty.view");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Faculty mapping" subtitle="Teacher ↔ course assignments."
      actions={<PendingNotice apiMarker="faculty mapping adapter — backend assignment endpoint pending" />}>
      <DataTable<Row> rows={[]} rowKey={(r) => Number(r.id)}
        emptyTitle="No mappings" emptyDescription="Awaiting the faculty-mapping backend endpoint."
        columns={[
          { key: "course", header: "Course" },
          { key: "faculty", header: "Faculty" },
          { key: "batches", header: "Batches" },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function CoursesMaterials() {
  const { role, ws, loading, permission } = useAdminPage("courses.materials.view");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Study materials" subtitle="Uploaded materials across courses."
      actions={<PendingNotice apiMarker="materials are managed inside each course's lessons" />}>
      <DataTable<Row> rows={[]} rowKey={(r) => Number(r.id)}
        emptyTitle="No materials"
        emptyDescription="Materials are uploaded per course inside the curriculum editor."
        columns={[
          { key: "course", header: "Course" },
          { key: "material", header: "Material" },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function CoursesCreditsPrerequisites() {
  const { role, ws, loading, permission } = useAdminPage("courses.credits.view");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Credits & prerequisites" subtitle="Credit weights and prerequisite chains."
      actions={<PendingNotice apiMarker="credits/prerequisites — backend pending" />}>
      <DataTable<Row> rows={[]} rowKey={(r) => Number(r.id)}
        emptyTitle="No credit rules"
        emptyDescription="Awaiting the credits backend endpoint."
        columns={[
          { key: "course", header: "Course" },
          { key: "credits", header: "Credits" },
          { key: "prerequisites", header: "Prerequisites" },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

// ----------------------------- ACADEMICS ------------------------------------

export function AcademicsDashboard() {
  const { role, ws, loading, permission } = useAdminPage("academics.timetable.view");
  const query = useQuery({ queryKey: ["aca-academics", ws?.institutionId], queryFn: () => academics(ws!.institutionId), enabled: !!ws });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Academics dashboard" subtitle="Terms, batches and the academic year.">
      <pre className="overflow-x-auto rounded-lg border border-ink-900/10 bg-white p-4 text-xs text-ink-700">
        {JSON.stringify(query.data ?? { message: "Loading…" }, null, 2)}
      </pre>
    </WorkspaceFrame>
  );
}

export function AcademicsCalendar() {
  const { role, ws, loading, permission } = useAdminPage("academics.calendar.view");
  const query = useQuery({ queryKey: ["aca-academics", ws?.institutionId], queryFn: () => academics(ws!.institutionId), enabled: !!ws });
  const terms = ((query.data?.terms ?? []) as Row[]);
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Academic calendar" subtitle="Terms and the academic year.">
      <DataTable<Row> rows={terms} loading={query.isLoading} rowKey={(r) => Number(r.id)}
        emptyTitle="No terms" columns={[
          { key: "name", header: "Term", render: (r) => String(r.name ?? "—") },
          { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status ?? "")} /> },
        ] as DataTableColumn<Row>[]} />
    </WorkspaceFrame>
  );
}

export function AcademicsTimetables() {
  const { role, ws, loading, permission } = useAdminPage("academics.timetable.manage");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Class timetables" subtitle="Per-batch weekly timetables."
      actions={<PendingNotice apiMarker="timetable builder — backend pending" />}>
      <DataTable<Row> rows={[]} rowKey={(r) => Number(r.id)}
        emptyTitle="No timetables" emptyDescription="Awaiting the timetable backend endpoint."
        columns={[
          { key: "batch", header: "Batch" },
          { key: "slots", header: "Weekly slots" },
        ] as DataTableColumn<Row>[]} />
    </WorkspaceFrame>
  );
}

export function AcademicsAttendanceLogs() {
  const { role, ws, loading, permission } = useAdminPage("academics.attendance_logs.view");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Daily attendance logs" subtitle="Marked attendance across batches."
      actions={<PendingNotice apiMarker="attendance log reader — data lives in campus_attendance" />}>
      <DataTable<Row> rows={[]} rowKey={(r) => Number(r.id)}
        emptyTitle="No logs" emptyDescription="Attendance appears once marking starts (Today → Attendance)."
        columns={[
          { key: "batch", header: "Batch" },
          { key: "day", header: "Day" },
          { key: "present", header: "Present" },
        ] as DataTableColumn<Row>[]} />
    </WorkspaceFrame>
  );
}

export function AcademicsSessionLogs() {
  const { role, ws, loading, permission } = useAdminPage("academics.sessions.view");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Session logs" subtitle="Taken sessions and lecture notes."
      actions={<PendingNotice apiMarker="session log reader — backend pending" />}>
      <DataTable<Row> rows={[]} rowKey={(r) => Number(r.id)}
        emptyTitle="No sessions" emptyDescription="Awaiting the session-log backend endpoint."
        columns={[
          { key: "batch", header: "Batch" },
          { key: "session", header: "Session" },
          { key: "taken_at", header: "Taken at" },
        ] as DataTableColumn<Row>[]} />
    </WorkspaceFrame>
  );
}

export function AcademicsDepartments() {
  const { role, ws, loading, permission } = useAdminPage("academics.departments.view");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Departments & programs" subtitle="Department and program registry."
      actions={<PendingNotice apiMarker="departments/programs — backend pending" />}>
      <DataTable<Row> rows={[]} rowKey={(r) => Number(r.id)}
        emptyTitle="No departments" emptyDescription="Awaiting the departments backend endpoint."
        columns={[
          { key: "department", header: "Department" },
          { key: "programs", header: "Programs" },
        ] as DataTableColumn<Row>[]} />
    </WorkspaceFrame>
  );
}

// ----------------------------- EXAMS ----------------------------------------

function examsColumns(): DataTableColumn<Row>[] {
  return [
    { key: "title", header: "Exam", render: (r) => String(r.title ?? r.name ?? "—") },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status ?? "draft")} /> },
  ];
}

export function ExamsDashboard() {
  const { role, ws, loading, permission } = useAdminPage("exams.schedule.view");
  const query = useQuery({ queryKey: ["aca-exams", ws?.institutionId], queryFn: () => exams(ws!.institutionId), enabled: !!ws });
  const items = query.data ?? [];
  const byStatus = new Map<string, number>();
  for (const exam of items) {
    const st = String(exam.status ?? "draft");
    byStatus.set(st, (byStatus.get(st) ?? 0) + 1);
  }
  const donut = [...byStatus.entries()].map(([label, value]) => ({ label, value }));
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Exams dashboard" subtitle="Every exam cycle at a glance.">
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-xl border border-ink-900/10 bg-limestone-50 px-4 py-3">
          <p className="text-xs uppercase tracking-wider text-ink-500">Exams</p>
          <p className="text-xl font-semibold text-ink-900">{items.length}</p>
        </div>
        <ChartCard title="Exams by status" loading={query.isLoading} empty={donut.length === 0}
          emptyMessage="No exams yet." height={200}>
          <DistributionDonutChart data={donut} />
        </ChartCard>
      </div>
    </WorkspaceFrame>
  );
}

export function ExamsSchedulesSeating() {
  const { role, ws, loading, permission } = useAdminPage("exams.seating.view");
  const query = useQuery({ queryKey: ["aca-exams", ws?.institutionId], queryFn: () => exams(ws!.institutionId), enabled: !!ws });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Exam schedules & seating" subtitle="Exam calendar and seating plans.">
      <DataTable<Row> rows={query.data ?? []} loading={query.isLoading} rowKey={(r) => Number(r.id)}
        emptyTitle="No exams" columns={examsColumns()} />
    </WorkspaceFrame>
  );
}

export function ExamsHallTicketsInvigilation() {
  const { role, ws, loading, permission } = useAdminPage("exams.invigilation.view");
  const query = useQuery({ queryKey: ["aca-exams", ws?.institutionId], queryFn: () => exams(ws!.institutionId), enabled: !!ws });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Hall tickets & invigilation" subtitle="Hall-ticket generation and invigilation duties.">
      <DataTable<Row> rows={query.data ?? []} loading={query.isLoading} rowKey={(r) => Number(r.id)}
        emptyTitle="No exams" columns={examsColumns()} />
    </WorkspaceFrame>
  );
}

export function ExamsMarksGrading() {
  const { role, ws, loading, permission } = useAdminPage("exams.marks.view");
  const query = useQuery({ queryKey: ["aca-exams", ws?.institutionId], queryFn: () => exams(ws!.institutionId), enabled: !!ws });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Marks & grading" subtitle="Marks entry and grading for each exam cycle.">
      <DataTable<Row> rows={query.data ?? []} loading={query.isLoading} rowKey={(r) => Number(r.id)}
        emptyTitle="No exams" columns={examsColumns()} />
    </WorkspaceFrame>
  );
}

export function ExamsResultsReportCards() {
  const { role, ws, loading, permission } = useAdminPage("exams.results.view");
  const query = useQuery({ queryKey: ["aca-exams", ws?.institutionId], queryFn: () => exams(ws!.institutionId), enabled: !!ws });
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Results & report cards" subtitle="Published results and printable report cards.">
      <DataTable<Row> rows={query.data ?? []} loading={query.isLoading} rowKey={(r) => Number(r.id)}
        emptyTitle="No exams" columns={examsColumns()} />
    </WorkspaceFrame>
  );
}

export function ExamsReevaluation() {
  const { role, ws, loading, permission } = useAdminPage("exams.reevaluation.view");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Re-evaluation" subtitle="Re-evaluation requests and outcomes."
      actions={<PendingNotice apiMarker="re-evaluation — backend pending" />}>
      <DataTable<Row> rows={[]} rowKey={(r) => Number(r.id)}
        emptyTitle="No re-evaluation requests"
        emptyDescription="Awaiting the re-evaluation backend endpoint."
        columns={[
          { key: "student", header: "Student" },
          { key: "exam", header: "Exam" },
          { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status ?? "")} /> },
        ] as DataTableColumn<Row>[]} />
    </WorkspaceFrame>
  );
}

// ----------------------------- PROGRESS -------------------------------------

export function ProgressDashboard() {
  const { role, ws, loading, permission } = useAdminPage("progress.progress.view");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Progress dashboard" subtitle="Learner performance across the campus.">
      <DataTable<Row> rows={[]} rowKey={(r) => Number(r.id)}
        emptyTitle="No learners in this campus yet"
        emptyDescription="Performance data appears once learners and marks exist."
        columns={[
          { key: "learner", header: "Learner" },
          { key: "average", header: "Average" },
        ] as DataTableColumn<Row>[]} />
    </WorkspaceFrame>
  );
}

export function ProgressAnalytics() {
  const { role, ws, loading, permission } = useAdminPage("progress.analytics.view");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Performance analytics" subtitle="Campus-wide performance analytics (Phase 6 charts)."
      actions={<PendingNotice apiMarker="analytics aggregation — backend pending" />}>
      <DataTable<Row> rows={[]} rowKey={(r) => Number(r.id)}
        emptyTitle="No analytics yet"
        emptyDescription="Awaiting the analytics backend endpoint."
        columns={[
          { key: "batch", header: "Batch" },
          { key: "average", header: "Average" },
        ] as DataTableColumn<Row>[]} />
    </WorkspaceFrame>
  );
}

export function ProgressGrowth() {
  const { role, ws, loading, permission } = useAdminPage("progress.growth.view");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Term-over-term growth" subtitle="Learner growth across terms."
      actions={<PendingNotice apiMarker="growth comparison — backend pending" />}>
      <DataTable<Row> rows={[]} rowKey={(r) => Number(r.id)}
        emptyTitle="No growth data"
        emptyDescription="Awaiting the growth backend endpoint."
        columns={[
          { key: "learner", header: "Learner" },
          { key: "delta", header: "Change" },
        ] as DataTableColumn<Row>[]} />
    </WorkspaceFrame>
  );
}

export function ProgressAtRisk() {
  const { role, ws, loading, permission } = useAdminPage("progress.atrisk.view");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="At-risk & interventions" subtitle="Learners needing support and the interventions logged."
      actions={<PendingNotice apiMarker="at-risk aggregation — backend pending" />}>
      <DataTable<Row> rows={[]} rowKey={(r) => Number(r.id)}
        emptyTitle="No at-risk learners"
        emptyDescription="Awaiting the at-risk backend endpoint."
        columns={[
          { key: "learner", header: "Learner" },
          { key: "risk", header: "Risk" },
        ] as DataTableColumn<Row>[]} />
    </WorkspaceFrame>
  );
}

export function ProgressOutcomeTracking() {
  const { role, ws, loading, permission } = useAdminPage("progress.outcomes.view");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Outcome tracking" subtitle="Learning outcome attainment."
      actions={<PendingNotice apiMarker="outcome tracking — backend pending" />}>
      <DataTable<Row> rows={[]} rowKey={(r) => Number(r.id)}
        emptyTitle="No outcome data"
        emptyDescription="Awaiting the outcomes backend endpoint."
        columns={[
          { key: "outcome", header: "Outcome" },
          { key: "attainment", header: "Attainment" },
        ] as DataTableColumn<Row>[]} />
    </WorkspaceFrame>
  );
}

export function ProgressReports() {
  const { role, ws, loading, permission } = useAdminPage("progress.reports.export");
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Progress reports" subtitle="Report-card generation and exports."
      actions={<PendingNotice apiMarker="report export — use the pilot report cards today" />}>
      <DataTable<Row> rows={[]} rowKey={(r) => Number(r.id)}
        emptyTitle="No report cycles"
        emptyDescription="Report cards are generated per learner in Today → Assessments today."
        columns={[
          { key: "learner", header: "Learner" },
          { key: "report", header: "Report" },
        ] as DataTableColumn<Row>[]} />
    </WorkspaceFrame>
  );
}
