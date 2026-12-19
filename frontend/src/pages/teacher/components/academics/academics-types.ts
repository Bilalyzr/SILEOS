/** Teacher Academics — shared payload types for the 4-tab workspace. */

export interface TimetableSlot {
  id: number;
  day_of_week: number; // 1=Mon ... 6=Sat
  period_no: number;
  start_time: string; // HH:MM
  end_time: string;   // HH:MM
  course_id: number;
  course_code: string;
  course_name: string;
  batch_id: number;
  batch_name: string;
  room_no: string | null;
  status: "REGULAR" | "SUBSTITUTE" | "CANCELLED";
  attendance_status: "PENDING" | "SUBMITTED" | "LOCKED";
  date?: string; // ISO date of this week's occurrence
}

export interface ClassAttendanceSession {
  id: number;
  date: string; // ISO date
  slot_id: number;
  course_id: number;
  batch_id: number;
  teacher_id: number;
  status: "OPEN" | "SUBMITTED" | "LOCKED";
  entries: AttendanceEntry[];
  submitted_at: string | null;
}

export interface AttendanceEntry {
  student_id: number;
  student_name: string;
  status: "PRESENT" | "ABSENT" | "LATE" | "OD";
  remark?: string;
  pre_tagged_od: boolean; // true if student has approved leave/OD
}

export interface LectureSessionLog {
  id: number;
  date: string; // ISO date
  course_id: number;
  course_code: string;
  course_name: string;
  batch_id: number;
  batch_name: string;
  unit_id: number | null;
  unit_no: number | null;
  unit_title: string;
  topic_covered: string;
  delivery_mode: "LECTURE" | "LAB" | "TUTORIAL";
  notes: string | null;
  teacher_id: number;
  unit_completed: boolean;
}

export interface StudentLeaveRequest {
  id: number;
  student_member_id: number;
  student_name: string;
  student_admission_no: string;
  batch_id: number;
  batch_name: string;
  leave_type: "MEDICAL" | "PERSONAL" | "ON_DUTY_EVENT" | "OD" | "ON_DUTY";
  from_date: string;
  to_date: string;
  reason: string;
  attachment_url: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewed_by: number | null;
  reviewed_at: string | null;
  review_remark: string | null;
  attendance_pct: number; // student's current attendance %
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

export interface AssignedCourse {
  course_id: number;
  course_code: string;
  course_name: string;
  batch_id: number;
  batch_name: string;
  credits: number;
  enrolled_count: number;
  syllabus_total_units: number;
  syllabus_completed_units: number;
  syllabus_pct: number;
}

export type AttendanceStatus = "PRESENT" | "ABSENT" | "LATE" | "OD";
export type DeliveryMode = "LECTURE" | "LAB" | "TUTORIAL";
export type LeaveType = "MEDICAL" | "PERSONAL" | "ON_DUTY_EVENT" | "OD" | "ON_DUTY";
export type LeaveStatus = "PENDING" | "APPROVED" | "REJECTED";
export type SessionStatus = "OPEN" | "SUBMITTED" | "LOCKED";
export type TimetableStatus = "REGULAR" | "SUBSTITUTE" | "CANCELLED";
export type AttendanceStatusTimetable = "PENDING" | "SUBMITTED" | "LOCKED";

export const ATTENDANCE_STATUS_LABELS: Record<AttendanceStatus, string> = {
  PRESENT: "Present",
  ABSENT: "Absent",
  LATE: "Late",
  OD: "On Duty",
};

export const DELIVERY_MODE_LABELS: Record<DeliveryMode, string> = {
  LECTURE: "Lecture",
  LAB: "Lab",
  TUTORIAL: "Tutorial",
};

export const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  MEDICAL: "Medical",
  PERSONAL: "Personal",
  ON_DUTY_EVENT: "On-Duty Event",
  OD: "On Duty",
  ON_DUTY: "On Duty",
};

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;