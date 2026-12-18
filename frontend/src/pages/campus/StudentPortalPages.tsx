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
// DashboardCanvas imports
import {
  CanvasHeader,
  KpiStrip,
  CanvasKpi,
  ChartTile,
  AnalyticsGrid,
  ColSpan,
  ActionStripCard,
  ActionStripItem,
} from "@/components/analytics/index";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, AreaChart, Area, Line } from "recharts";
import { CalendarDays, CreditCard, FileText, Clock, AlertCircle, BookOpen, ChevronRight } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { format, parseISO, isPast } from "date-fns";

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
  const iid = ws?.institutionId;

  // Fetch data for KPIs and charts
  const { data: today } = useQuery({
    queryKey: ["student-today", iid],
    queryFn: () => api.get(`/institutions/${iid}/today`).then((r) => r.data),
    enabled: !!iid,
  });

  const attendanceSummary = useQuery({
    queryKey: ["student-attendance-summary", iid],
    queryFn: () => api.get<{ overall_pct: number; status: string; subjects: Array<{ course_name: string; percentage: number }> }>(`/institutions/${iid}/student/attendance`).then((r) => r.data),
    enabled: !!iid,
  });

  const assignments = useQuery({
    queryKey: ["student-assignments", iid],
    queryFn: () => api.get<{ pending: number; due_24h: number; overdue: number; items: Array<{ title: string; due_at: string; course_name: string }> }>(`/institutions/${iid}/student/assignments`).then((r) => r.data),
    enabled: !!iid,
  });

  const fees = useQuery({
    queryKey: ["student-fees", iid],
    queryFn: () => api.get<{ balance_due: number; status: string }>(`/institutions/${iid}/finance/my`).then((r) => r.data),
    enabled: !!iid,
  });

  const results = useQuery({
    queryKey: ["student-results", iid],
    queryFn: () => api.get<{ sgpa: number; cgpa: number; term_history: Array<{ term_label: string; sgpa: number }> }>(`/institutions/${iid}/student/results`).then((r) => r.data),
    enabled: !!iid,
  });

  const timetable = useQuery({
    queryKey: ["student-timetable", iid],
    queryFn: () => api.get<Array<{ day_of_week: number; period_no: number; start_time: string; end_time: string; course_name: string; faculty_name: string; room_no: string }>>(`/institutions/${iid}/student/timetable`).then((r) => r.data),
    enabled: !!iid,
  });

  const notices = useQuery({
    queryKey: ["student-notices", iid],
    queryFn: () => api.get<Array<{ id: number; title: string; priority: string; category: string; published_at: string }>>(`/institutions/${iid}/student/notices`).then((r) => r.data),
    enabled: !!iid,
  });

  // KPI data
  const attendanceSummaryData = attendanceSummary.data;
  const assignmentsData = assignments.data;
  const feesData = fees.data;
  const resultsData = results.data;
  const timetableData = timetable.data;
  const noticesData = notices.data;

  // KPI data
  const overallAttendance = attendanceSummaryData?.overall_pct ?? 0;
  const attendanceStatus = attendanceSummaryData?.status ?? "SAFE";
  const pendingAssignments = assignmentsData?.pending ?? 0;
  const due24h = assignmentsData?.due_24h ?? 0;
  const feeBalance = feesData?.balance_due ?? 0;
  const feeStatus = feesData?.status ?? "clear";
  const currentCGPA = resultsData?.cgpa ?? 0;
  const lastTermSGPA = resultsData?.term_history?.[0]?.sgpa ?? 0;
  const sgpaDelta = resultsData?.term_history?.[0]?.sgpa && resultsData?.term_history?.[1]?.sgpa
    ? ((resultsData.term_history[0].sgpa - resultsData.term_history[1].sgpa) > 0 ? "+" : "") + (resultsData.term_history[0].sgpa - resultsData.term_history[1].sgpa).toFixed(2)
    : "0";

  // KPI cards
  const kpis: CanvasKpi[] = [
    {
      label: "Overall Attendance",
      value: <span className="text-2xl font-bold tabular-nums">{overallAttendance.toFixed(1)}%</span>,
      delta: attendanceDelta,
      deltaDirection: attendanceDeltaDirection,
      deltaTone: attendanceDeltaTone,
    },
    {
      label: "Current CGPA / Avg",
      value: <span className="text-2xl font-bold tabular-nums">{currentCGPA.toFixed(2)}</span>,
      delta: `${sgpaDelta} vs last term`,
      deltaDirection: parseFloat(sgpaDelta) >= 0 ? "up" : "down",
      deltaTone: parseFloat(sgpaDelta) >= 0 ? "good" : "bad",
    },
    {
      label: "Pending Assignments",
      value: <span className="text-2xl font-bold tabular-nums">{pendingAssignments}</span>,
      delta: assignmentsDelta,
      deltaDirection: assignmentsDeltaDirection,
      deltaTone: assignmentsDeltaTone,
    },
    {
      label: "Fee Status",
      value: <span className="text-2xl font-bold tabular-nums">{feeBalance === 0 ? "Cleared" : `₹${feeBalance.toLocaleString()} Due`}</span>,
      delta: feeStatus === "clear" ? "Cleared" : `${feeBalance.toLocaleString()} Due`,
      deltaDirection: feeBalance === 0 ? "up" : "down",
      deltaTone: feeBalance === 0 ? "good" : "bad",
    },
  ];

  // KPI delta calculations
  const attendanceDelta = attendanceStatus === "SAFE" ? "Safe" : attendanceStatus === "WARNING" ? "Warning" : "At Risk";
  const attendanceDeltaDirection = attendanceStatus === "SAFE" ? "up" : "down";
  const attendanceDeltaTone = attendanceStatus === "SAFE" ? "good" : attendanceStatus === "WARNING" ? "neutral" : "bad";

  const assignmentsDelta = due24h > 0 ? `${due24h} due in 24h` : "All on track";
  const assignmentsDeltaDirection = due24h > 0 ? "down" : "up";
  const assignmentsDeltaTone = due24h > 0 ? "bad" : "good";

  // Attendance breakdown chart data
  const attendanceChartData = attendanceSummaryData?.subjects?.map((s) => ({
    name: s.course_name.length > 20 ? s.course_name.slice(0, 20) + "..." : s.course_name,
    percentage: s.percentage,
  })) ?? [];

  // Term performance trend data
  const termPerformanceData = resultsData?.term_history?.map((t) => ({
    term: t.term_label,
    sgpa: t.sgpa,
  }).reverse() ?? []);

  // Today's timetable (max 5)
  const todayTimetable = timetableData?.filter((t) => t.day_of_week === new Date().getDay() - 1 || (t.day_of_week === 6 && new Date().getDay() === 0)) // Sunday = 0, adjust for 0=Mon
    .sort((a, b) => a.period_no - b.period_no)
    .slice(0, 5) ?? [];

  // Upcoming deadlines (assignments + exams)
  const upcomingAssignments = assignmentsData?.items?.slice(0, 3) ?? [];
  const upcomingExams = []; // Would come from exams endpoint

  // Unread urgent notices
  const urgentNotices = noticesData?.filter((n) => n.priority === "URGENT" && !n.is_read).slice(0, 2) ?? [];

  // CTA
  const cta = feeBalance > 0
    ? { label: "Pay Dues", to: `/institutions/${iid}/student/fees` }
    : due24h > 0
      ? { label: "Submit Assignment", to: `/institutions/${iid}/student/courses` }
      : { label: "View Timetable", to: `/institutions/${iid}/student/academics` };

  if (loading || !ws) return <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission} title="My Dashboard" subtitle="Loading..." />;

  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission={permission}
      title="Welcome back, {today.data?.student?.first_name || 'Student'}"
      subtitle="Your campus day at a glance"
      actions={cta ? (
        <Button onClick={() => { if (cta.to) window.location.href = cta.to; }}>
          {cta.label}
        </Button>
      ) : null}>
      {/* Band 1: Header + KPI Strip */}
      <CanvasHeader
        title="Welcome back"
        subtitle={`Program • Batch • Current Term`}
        cta={cta}
      />
      <KpiStrip items={kpis} loading={loading} />

      {/* Band 2: Analytics Grid */}
      <AnalyticsGrid>
        <ColSpan span={8}>
          <ChartTile
            title="Subject-wise Attendance"
            loading={!attendanceSummaryData}
            empty={attendanceChartData.length === 0}
            emptyMessage="No attendance data available yet."
          >
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={attendanceChartData} layout="vertical" margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e7ec" vertical={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={{ stroke: "#e4e7ec" }} tickLine={false} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} width={180} />
                <Tooltip contentStyle={{ background: "#fff", border: "#e4e7ec", borderRadius: "8px" }} />
                <Bar dataKey="percentage" name="Attendance %" fill="#f97316" radius={[0, 4, 4, 0]} maxBarSize={30} />
              </BarChart>
            </ResponsiveContainer>
          </ChartTile>
        </ColSpan>
        <ColSpan span={4}>
          <ChartTile
            title="Term Performance Trend"
            loading={!resultsData}
            empty={termPerformanceData.length === 0}
            emptyMessage="No term results published yet."
          >
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={termPerformanceData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorSgpa" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f97316" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e7ec" vertical={false} />
                <XAxis dataKey="term" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={{ stroke: "#e4e7ec" }} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} domain={[0, "auto"]} />
                <Tooltip contentStyle={{ background: "#fff", border: "#e4e7ec", borderRadius: "8px" }} />
                <Area type="monotone" dataKey="sgpa" name="SGPA" stroke="#f97316" strokeWidth={2} fillOpacity={1} fill="url(#colorSgpa)" />
              </AreaChart>
            </ResponsiveContainer>
          </ChartTile>
        </ColSpan>
      </AnalyticsGrid>

      {/* Band 3: Action Strip */}
      <div className="grid gap-6 lg:grid-cols-12">
        <ColSpan span={8}>
          <ActionStripCard
            title="Today's Schedule"
            viewAllTo={`/institutions/${iid}/student/academics`}
            items={todayTimetable.map((t, idx) => ({
              id: idx,
              primary: `${t.start_time} – ${t.end_time}  ${t.course_name}`,
              secondary: `${t.faculty_name} • ${t.room_no}`,
              status: t.day_of_week === new Date().getDay() - 1 ? <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-100 text-amber-800">Now</span> : null,
            }))}
          />
        </ColSpan>
        <ColSpan span={4}>
          <ActionStripCard
            title="Upcoming Deadlines & Notices"
            viewAllTo={`/institutions/${iid}/student/courses`}
            items={[
              ...upcomingAssignments.map((a, idx) => ({
                id: `a-${idx}`,
                primary: a.title,
                secondary: `Due ${format(parseISO(a.due_at), "PP")} • ${a.course_name}`,
                status: isPast(parseISO(a.due_at)) ? <span className="text-rose-600 font-medium">Overdue</span> : <span className="text-amber-600 font-medium">Pending</span>,
              })),
              ...urgentNotices.map((n, idx) => ({
                id: `n-${idx}`,
                primary: n.title,
                secondary: n.category,
                status: <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-rose-100 text-rose-800">Urgent</span>,
              })),
            ]}
          />
        </ColSpan>
      </div>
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