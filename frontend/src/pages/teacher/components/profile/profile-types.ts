/** Teacher Profile — API shapes (profile, workload, leave). */
export interface WorkloadCourse { id: number; title: string; batch_name: string }
export interface Workload { course_count: number; batch_count: number; weekly_hours: number; weekly_classes: number; courses: WorkloadCourse[] }
export interface Notifications { email: boolean; push: boolean; digest: boolean }
export interface TeacherProfileData {
  member_id: number; name: string; email: string; role: string; department: string | null; employee_id: string | null; designation: string | null;
  phone: string | null; office_hours: string | null; notifications: Notifications; workload: Workload;
}
export interface ProfilePatch { phone?: string; office_hours?: string; notify_email?: boolean; notify_push?: boolean; notify_digest?: boolean }

export interface LeaveType { id: number; code: string; name: string; annual_quota: number }
export interface LeaveBalance { type_id: number; code: string; name: string; quota: number; used: number; remaining: number }
export type LeaveStatus = "pending" | "approved" | "rejected" | "cancelled";
export interface LeaveRequest {
  id: number; type_id: number; type_code: string | null; type_name: string | null; starts_on: string; ends_on: string; days: number;
  note: string; status: LeaveStatus; decision_note: string | null;
}
export interface LeaveCandidate { member_id: number; name: string }
export interface LeaveSlot { event_id: number; title: string; batch_name: string; room: string | null; starts_at: string; ends_at: string; candidates: LeaveCandidate[] }
export interface LeaveApplyBody { type_id: number; starts_on: string; ends_on: string; note: string; handovers: { event_id: number; member_id: number }[] }
