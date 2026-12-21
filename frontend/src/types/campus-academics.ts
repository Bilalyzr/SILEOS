/** Phase A3: academics and exam desk shapes. */
export interface SlotCheck { ok: boolean; clashes: { kind: "teacher" | "room" | "batch" | "time"; slot_id?: number; message: string }[] }
export interface Course {
  id: number; code: string; title: string; credits: number; department_id: number | null; total_units: number;
  batch_id: number | null; published: boolean; units_defined: number; units_completed: number;
}
export interface SyllabusRow {
  course_id: number; code: string; title: string; faculty: string[]; units_planned: number; units_defined: number;
  units_completed: number; completion_pct: number;
}
export interface AttendanceRow {
  member_id: number; name: string; roll_no: string; batch_id: number; batch: string; attended: number; marked: number;
  pct: number; below: boolean; condoned: boolean;
}
export interface AttendanceMonitor { threshold: number; since: string; until: string; students: number; below: number; rows: AttendanceRow[] }
export interface CondonationRow {
  id: number; student_member_id: number; student: string; exam_cycle_id: number; cycle: string; attendance_pct: number;
  reason: string; approved_by: string; approved_at: string | null; status: "ACTIVE" | "REVOKED";
}
export type CalendarKind = "holiday" | "exam" | "event";
export interface CalendarEntry { id: number; title: string; kind: CalendarKind; starts_on: string; ends_on: string; description: string }
export interface Term { id: number; name: string; starts_on: string; ends_on: string }
export interface CalendarData { entries: CalendarEntry[]; terms: Term[] }
export interface PublishTimetableResult { created: number; replaced: number; slots: number; skipped_holidays: number }

export interface Invigilator { id: number; member_id: number; name: string; hall: string }
export interface ExamPaper {
  id: number; exam_id: number; exam_name: string; course_id: number | null; course: string; batch_id: number; batch: string;
  date: string; start_time: string; end_time: string; hall: string; seating_capacity: number; max_marks: number; pass_marks: number;
  students: number; invigilators: Invigilator[];
}
export interface TeacherFree { member_id: number; name: string; free: boolean; busy_with: string }
export type SheetState = "NOT_STARTED" | "DRAFT" | "SUBMITTED_LOCKED" | "APPROVED";
export interface ModerationSheet {
  paper_id: number; course: string; batch: string; state: SheetState; students: number; entered: number; pass_pct: number; average: number;
}
export interface Moderation {
  cycle: { id: number; name: string; status: string }; sheets: ModerationSheet[]; approved: number; total: number; all_approved: boolean;
}
export interface SheetDetail {
  paper_id: number; course: string; exam: string; max_marks: number; pass_marks: number; state: SheetState; students: number;
  stats: { entered: number; present: number; absent: number; pass_pct: number; average: number; highest: number; lowest: number; distribution: { label: string; count: number }[] };
}
export interface PublishPreview {
  cycle: { id: number; name: string; status: string }; sheets: number; approved: number; students: number; withheld: number;
  with_arrears: number; blockers: string[]; can_publish: boolean;
}
export interface ReevalRow {
  id: number; student_member_id: number; student: string; exam: string; subject: string; reason: string; status: string;
  original_marks: number | null; revised_marks: number | null; max_marks: number | null; remark: string; finalized: boolean;
  can_finalize: boolean; cycle_id: number | null;
}
export interface FinalizeResult { reeval: ReevalRow; result: { before: [number, number, string] | null; after: [number, number, string] } | null }
