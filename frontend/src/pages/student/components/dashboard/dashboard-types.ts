/** Response shapes behind /student/dashboard (GET /institutions/:id/today plus the student readers). */

export interface TodayMetric { key: string; label: string; value: string; detail?: string; tone?: string }
export interface TodayAction {
  id: string; kind: string; title: string; detail?: string; priority?: string; status?: string;
  due_at?: string | null; href?: string; cta_label?: string;
}
export interface TodayScheduleItem {
  id: number | string; title: string; kind: string; starts_at: string; ends_at?: string | null; location?: string; href?: string;
}
export interface TodayNotice { id: number | string; title: string; detail?: string; tone?: string; href?: string }
export interface TodayPayload {
  greeting?: string; headline?: string;
  metrics?: TodayMetric[]; actions?: TodayAction[]; schedule?: TodayScheduleItem[]; notices?: TodayNotice[];
  student?: { first_name?: string } | null;
}
export interface AttendanceRow { course_id?: number; course_name: string; percentage: number; min_required_pct?: number; status?: string }
export interface ProgressSnapshot {
  term_history?: { termLabel: string; sgpa: number; percentage: number; attendancePct: number }[];
  subject_mastery?: { course_name: string; score: number; max_score: number }[];
}
export interface AssignmentRow { id: number; title: string; due_at: string; submission?: { status?: string } | null }
export interface FeeAccounts { assignments?: { balance?: number; paid_total?: number }[] }
