/** Campus admin API (Phase A1): the shapes /institutions/{id}/admin/... returns. Statuses are the API's upper-case words. */
export type ApplicationStage =
  | "INQUIRY" | "APPLIED" | "DOCS_VERIFIED" | "SHORTLISTED" | "OFFER_SENT" | "ENROLLED" | "WAITLISTED" | "REJECTED";
export type DocStatus = "PENDING" | "VERIFIED" | "REJECTED";
export type SlotStatus = "REGULAR" | "SUBSTITUTE" | "CANCELLED";
export type CycleStatus = "DRAFT" | "SCHEDULED" | "MARKS_COLLECTING" | "MODERATION" | "PUBLISHED";
export type FacilityType = "LAB" | "SMART_CLASS" | "SEMINAR_HALL" | "AUDITORIUM";
export type ApprovalKind = "concession" | "refund" | "expense" | "leave" | "certificate" | "facility_booking";

export interface AdmissionApplication {
  id: number; application_no: string; applicant_name: string; phone: string; email: string;
  program_id: number; academic_year: string; entrance_score: number | null;
  documents: { type: string; status: DocStatus; url: string | null }[];
  stage: ApplicationStage; fee_paid: boolean; created_student_id: number | null;
}
export interface AcademicYear {
  id: number; label: string; start_date: string; end_date: string; is_active: boolean;
  min_attendance_pct: number; approval_expense_limit: number;
}
export interface AdminBatch {
  id: number; code: string; name: string; program_id: number | null; department_id: number | null;
  academic_year: string; academic_year_id: number | null; max_capacity: number; current_strength: number;
  mentor_member_id: number | null; status: "ACTIVE" | "PROMOTED" | "ARCHIVED";
}
export interface MasterSlot {
  id: number; academic_year_id: number | null; batch_id: number; course_id: number | null; teacher_member_id: number;
  room_no: string; day_of_week: number; period_no: number; start_time: string; end_time: string; status: SlotStatus;
  substitute_teacher_member_id: number | null; substitute_from: string | null; substitute_to: string | null; leave_id: number | null;
}
export interface ExamCycle {
  id: number; name: string; academic_year: string; academic_year_id: number | null; term_label: string;
  start_date: string; end_date: string; status: CycleStatus;
}
export interface GradingBand { grade: string; min_pct: number; max_pct: number; grade_point: number; is_pass: boolean }
export interface ApprovalItem {
  key: string; kind: ApprovalKind; id: number; title: string; subtitle: string; requested_by: string;
  requested_at: string | null; amount: number; href: string;
}
export interface ApprovalInbox { total: number; counts: Record<ApprovalKind, number>; items: ApprovalItem[] }
export interface ChartPoint { label: string; value: number }
export interface AdminDashboard {
  as_of: string; days: number; currency: string;
  kpis: {
    active_students: number; active_staff: number; campus_attendance_pct: number;
    fee_collection_rate: number; total_collected: number; pending_approvals: number;
  };
  charts: {
    admissions_funnel: ChartPoint[]; collection_trend: unknown[]; hostel_utilization: ChartPoint[];
    transport_utilization: ChartPoint[]; attendance_trend: ChartPoint[];
  };
  top_approvals: ApprovalItem[];
  top_alerts: { key: string; tone: "red" | "amber"; text: string; href: string }[];
}
export interface EnrollResult {
  application: AdmissionApplication; student_member_id: number; user_id: number; email: string;
  temporary_password: string; batch: { id: number; name: string; current_strength: number; max_capacity: number };
  invoice: Record<string, unknown> | null;
}
