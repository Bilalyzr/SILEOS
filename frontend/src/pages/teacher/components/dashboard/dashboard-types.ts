/** /teacher/dashboard payload (GET /institutions/{id}/teacher/dashboard). */
export type Period = "today" | "7d" | "term";
export type ScheduleState = "now" | "next" | "upcoming" | "done";

export interface DashboardKpis {
  classes_today: number;
  classes_marked: number;
  classes_pending: number;
  avg_attendance: number;
  attendance_records: number;
  pending_grading: number;
  at_risk: number;
  student_count: number;
}
export interface CourseAttendance { label: string; percent: number; present: number; total: number }
export interface ScoreBand { label: string; count: number }
export interface ScheduleItem {
  id: number; title: string; batch_name: string; room: string;
  starts_at: string; ends_at: string; state: ScheduleState; attendance_marked: boolean;
}
export interface QueueItem { id: string; kind: "grading" | "marks" | "od"; title: string; detail: string; href: string; count: number }
export interface TeacherDashboardData {
  period: Period; greeting: string; first_name: string; department: string; term: string;
  kpis: DashboardKpis; attendance_by_course: CourseAttendance[]; target: number;
  score_distribution: ScoreBand[]; scored_count: number;
  schedule: ScheduleItem[]; queue: QueueItem[]; queue_total: number;
}
