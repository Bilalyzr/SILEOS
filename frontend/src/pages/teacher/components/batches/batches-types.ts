/** Teacher Batches — payload types (mirror backend campus_teacher_roster / campus_teacher_profile). */

export interface TeacherBatch { id: number; name: string; department: string; academic_year: string; student_count: number; mentee_count?: number; is_mentor?: boolean }

export interface RosterStudent {
  member_id: number;
  roll_number: string;
  name: string;
  attendance_pct: number | null;
  latest_score: number | null;
  average: number | null;
  at_risk: boolean;
  risk_reasons: string[];
}

export interface MentorNote {
  id: number;
  trigger_reason: string;
  notes: string;
  action_plan: string;
  follow_up_on: string | null;
  status: "open" | "in_progress" | "resolved";
  created_at: string;
}

export interface StudentAcademic extends Omit<RosterStudent, "roll_number"> {
  roll_number: string;
  batch_name: string;
  attendance_counts: { present: number; absent: number; late: number; excused: number };
  recent_absences: string[];
  recent_marks: { title: string; score: number; max: number; pct: number; date: string }[];
  guardian: { name: string; relation: string; phone: string; verified: boolean } | null;
  mentor_notes: MentorNote[];
}

export type NoticePriority = "NORMAL" | "IMPORTANT" | "URGENT";

export interface BatchNotice {
  id: number;
  title: string;
  body: string;
  priority: NoticePriority;
  batch_id: number;
  batch_name: string;
  course_id: number | null;
  attachment_url: string | null;
  published_at: string;
}

export interface NoticeBody {
  batch_id: number;
  course_id: number | null;
  title: string;
  body: string;
  priority: NoticePriority;
  attachment: string | null;
}

export const PRIORITY_LABELS: Record<NoticePriority, string> = { NORMAL: "Normal", IMPORTANT: "Important", URGENT: "Urgent" };
