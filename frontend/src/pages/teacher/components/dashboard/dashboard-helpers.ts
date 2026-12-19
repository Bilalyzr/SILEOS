/**
 * Teacher dashboard helpers — derived KPIs, chart arrays, and safe defaults
 * for the 3-band Canvas. Mirrors student dashboard-helpers patterns.
 */
import type {
  TeacherTodayPayload,
  TeacherKpiItem,
  AttendanceBarItem,
  TrendPoint,
  TeacherAttendanceRow,
  TeacherProgressSnapshot,
  TodayScheduleItem,
  TodayAction,
  TodayNotice,
} from "./dashboard-types";

/**
 * Safe number formatter — returns 0 for null/undefined/NaN.
 */
export function n(x: number | null | undefined): number {
  return Number.isFinite(x as number) ? (x as number) : 0;
}

/**
 * Safe percent formatter — 0 when total is 0, else rounded integer.
 */
export function pct(present: number, total: number): number {
  const t = n(total);
  return t === 0 ? 0 : Math.round((n(present) * 100) / t);
}

/**
 * Derive the 4 teacher KPIs from the /today payload and supplemental data.
 * Returns safe numeric defaults (0, never null/NaN).
 */
export function teacherKpis(
  today: TeacherTodayPayload | undefined,
  attendance: TeacherAttendanceRow[] | undefined,
  progress: TeacherProgressSnapshot | undefined
): TeacherKpiItem[] {
  const classesToday = today?.schedule?.length ?? 0;
  const avgAttendance = attendance?.length
    ? Math.round(attendance.reduce((s, a) => s + a.percent, 0) / attendance.length)
    : 0;
  const pendingGrading = progress?.pending_grading ?? 0;
  const atRiskMentees = today?.actions?.filter(
    (a) => a.kind === "student_at_risk" || a.kind === "attendance_below_threshold"
  ).length ?? 0;

  return [
    {
      key: "classes",
      label: "Classes Today",
      value: classesToday,
      detail: classesToday === 1 ? "class scheduled" : "classes scheduled",
      tone: "orange",
    },
    {
      key: "attendance",
      label: "Avg Attendance %",
      value: `${avgAttendance}%`,
      detail: attendance?.length ? `${attendance.length} classes with data` : "No attendance records",
      tone: avgAttendance >= 85 ? "green" : avgAttendance >= 75 ? "amber" : "red",
    },
    {
      key: "grading",
      label: "Pending Grading",
      value: pendingGrading,
      detail: pendingGrading === 1 ? "submission awaiting grade" : "submissions awaiting grade",
      tone: pendingGrading > 0 ? "amber" : "green",
    },
    {
      key: "at-risk",
      label: "At-Risk Mentees",
      value: atRiskMentees,
      detail: atRiskMentees === 1 ? "student needs attention" : "students need attention",
      tone: atRiskMentees > 0 ? "red" : "blue",
    },
  ] as TeacherKpiItem[];
}

/**
 * Transform teacher attendance rows into chart bars data.
 */
export function teacherAttendanceBars(rows: TeacherAttendanceRow[] | undefined): AttendanceBarItem[] {
  return (rows ?? []).map((r) => ({
    label: r.course_name || r.batch_name,
    present: n(r.present),
    total: n(r.total),
    percent: n(r.percent),
  }));
}

/**
 * Transform teacher progress data into term trend points.
 * If no real data, returns empty array (chart will show empty state).
 */
export function teacherTermTrend(_progress: TeacherProgressSnapshot | undefined): TrendPoint[] {
  // The backend /teacher/progress endpoint should return per-term data.
  // For now, return empty array since we don't have term-level breakdown in the current payload.
  // This will be populated when the backend adds term breakdown.
  return [];
}

/**
 * Extract today's schedule (top 5) from the payload.
 */
export function listSchedule(payload: TeacherTodayPayload | undefined): TodayScheduleItem[] {
  return (payload?.schedule ?? []).slice(0, 5);
}

/**
 * Extract priority actions (top 5) from the payload.
 * Filters to only pending grading + student OD approvals.
 */
export function listActions(payload: TeacherTodayPayload | undefined): TodayAction[] {
  const priorityKinds = ["grading_pending", "attendance_pending", "student_at_risk", "attendance_below_threshold", "od_approval"];
  return (payload?.actions ?? [])
    .filter((a) => a.status === "open" && priorityKinds.includes(a.kind))
    .slice(0, 5);
}

/**
 * Extract unread notices (top 5) from the payload.
 */
export function listNotices(payload: TeacherTodayPayload | undefined): TodayNotice[] {
  return (payload?.notices ?? []).slice(0, 5);
}