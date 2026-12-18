/** Shapes of GET /institutions/{id}/exams and /exams/{id}/results/me (campus_exams service). */

export interface ExamPaper {
  id: number;
  exam_id: number;
  batch_id: number;
  batch_name: string | null;
  subject: string;
  max_marks: number;
  pass_marks: number;
  starts_at: string;
  ends_at: string;
  duration_minutes: number;
  room: string | null;
}

export interface CampusExam {
  id: number;
  term_id: number;
  term_name: string | null;
  name: string;
  kind: string;
  status: string;
  papers: ExamPaper[];
}

export interface PaperMark { marks: number | null; absent: boolean; remarks: string }

export interface ExamResult {
  exam: { id: number; name: string; status: string };
  batch_name: string | null;
  papers: { id: number; subject: string; max_marks: number; pass_marks: number }[];
  member_id: number;
  roll_number: string;
  marks: Record<string, PaperMark>;
  total: number;
  max_total: number;
  percent: number | null;
  passed: boolean;
  rank: number | null;
  students: number;
}

/** A published exam with the student's result, when one exists. */
export interface ExamWithResult { exam: CampusExam; result: ExamResult | null }

export type ReevalStatus = "PENDING" | "APPROVED" | "REJECTED" | "COMPLETED";

export interface ReevaluationRequest {
  id: number;
  exam_id: number;
  subject: string;
  reason: string;
  status: ReevalStatus;
  fee_amount: number | null;
  created_at: string;
}
