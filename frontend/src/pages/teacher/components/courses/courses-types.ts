/** Teacher Courses — payload types for the 3-tab workspace (mirrors backend campus_teacher_courses). */

export interface AssignedCourse {
  course_id: number;
  course_code: string;
  course_name: string;
  batch_id: number;
  batch_name: string;
  enrolled_count: number;
  syllabus_total_units: number;
  syllabus_completed_units: number;
  syllabus_pct: number;
}

export interface SyllabusUnit {
  id: number;
  course_id: number;
  unit_no: number;
  title: string;
  topics: string[];
  is_completed: boolean;
  completed_at: string | null;
}

export type MaterialType = "PDF" | "SLIDES" | "VIDEO" | "LINK";

export interface StudyMaterial {
  id: number;
  course_id: number;
  unit_id: number | null;
  unit_no: number | null;
  title: string;
  material_type: MaterialType;
  /** `https://…` link, or `material:<file>` for an uploaded file. */
  file_url: string;
  uploaded_at: string;
  uploaded_by: number;
  published: boolean;
}

export type AssignmentStatus = "DRAFT" | "PUBLISHED" | "CLOSED";

export interface TeacherAssignment {
  id: number;
  course_id: number;
  batch_id: number;
  course_name: string;
  batch_name: string;
  title: string;
  instructions: string;
  due_at: string;
  max_marks: number;
  allow_late: boolean;
  status: AssignmentStatus;
  submitted_count: number;
  graded_count: number;
  total_students: number;
  created_by: number;
  created_at: string;
}

export type SubmissionStatus = "NOT_SUBMITTED" | "SUBMITTED" | "LATE" | "GRADED" | "RETURNED_FOR_REVISION";

export interface StudentSubmission {
  id: number;
  assignment_id: number;
  student_id: number;
  student_name: string;
  student_admission_no: string;
  submitted_at: string | null;
  attachment_url: string | null;
  submission_note: string;
  status: SubmissionStatus;
  marks_obtained: number | null;
  feedback: string | null;
  graded_at: string | null;
  graded_by: number | null;
  is_late: boolean;
}

export interface SubmissionsPayload {
  assignment: TeacherAssignment;
  submissions: StudentSubmission[];
}

export interface GradeResult {
  submission: Pick<StudentSubmission, "student_id" | "status" | "marks_obtained" | "feedback" | "graded_at">;
  counters: Pick<TeacherAssignment, "total_students" | "submitted_count" | "graded_count">;
}

export const MATERIAL_TYPE_LABELS: Record<MaterialType, string> = { PDF: "PDF", SLIDES: "Slides", VIDEO: "Video", LINK: "Link" };
export const ASSIGNMENT_STATUS_LABELS: Record<AssignmentStatus, string> = { DRAFT: "Draft", PUBLISHED: "Published", CLOSED: "Closed" };
export const SUBMISSION_STATUS_LABELS: Record<SubmissionStatus, string> = {
  NOT_SUBMITTED: "Not Submitted",
  SUBMITTED: "Submitted",
  LATE: "Late",
  GRADED: "Graded",
  RETURNED_FOR_REVISION: "Returned",
};
