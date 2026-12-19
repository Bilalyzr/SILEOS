/** Teacher Exams — API shapes (mirrors backend campus_teacher_exams). */
export type ExamStatus = "draft" | "scheduled" | "published";

export interface ExamPaper {
  paper_id: number;
  exam_id: number;
  exam_name: string;
  exam_kind: string;
  exam_status: ExamStatus;
  batch_id: number;
  batch_name: string;
  subject: string;
  max_marks: number;
  pass_marks: number;
  starts_at: string;
  duration_minutes: number;
  room: string | null;
  locked: boolean;
  locked_at: string | null;
  student_count: number;
  marked_count: number;
}

export interface SheetRow {
  member_id: number;
  roll_number: string | null;
  name: string;
  marks: number | null;
  absent: boolean;
  remarks: string | null;
}
export interface MarkSheet { paper: ExamPaper; rows: SheetRow[] }
export interface SheetEntry { member_id: number; marks: number | null; absent: boolean; remarks: string }

export interface InvigilationDuty {
  id: number;
  exam_name: string;
  subject: string;
  starts_at: string;
  duration_minutes: number;
  hall: string | null;
  reporting_at: string | null;
}

export interface Reevaluation {
  id: number;
  student_member_id: number;
  student_name: string;
  exam_name: string;
  subject: string;
  reason: string;
  status: string;
  original_marks: number | null;
  max_marks: number;
  revised_marks: number | null;
  remark: string | null;
  requested_at: string;
}
export interface ReviewBody { outcome: "revise" | "reject"; revised_marks?: number; remark: string }
