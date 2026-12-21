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
  module: "Finance" | "Faculty" | "Student" | "Resources"; category: "finance" | "expense" | "leave" | "certificate" | "facility"; high_value: boolean;
}
export interface ApprovalInbox { total: number; counts: Record<ApprovalKind, number>; items: ApprovalItem[]; expense_limit: number }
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
  overview: DashboardOverview;
}
export type DashboardPeriod = "today" | "7d" | "30d" | "term";
export interface CapacitySlice { key: "academic" | "hostel" | "transport"; label: string; used: number; total: number; pct: number }
export interface DashboardOverview {
  period: DashboardPeriod | string; window: { start: string; end: string; days: number }; academic_year: string | null; enrollment_yoy_pct: number | null;
  registers_today: { batches_marked: number; batches_total: number }; monthly: { label: string; collected: number; admissions: number }[];
  capacity: CapacitySlice[]; attendance_floor: number;
}
export interface EnrollResult {
  application: AdmissionApplication; student_member_id: number; roll_no: string; user_id: number; email: string;
  temporary_password: string; batch: { id: number; name: string; current_strength: number; max_capacity: number };
  invoice: Record<string, unknown> | null;
}

// ------------------------------------------------------------------ Phase A2
export interface DeskDocument { id: number; label: string; kind: string; required: boolean; status: string; rejection_reason: string }
export interface NextMove { action: "next" | "accept_offer"; to: ApplicationStage; label: string }
export interface DeskApplication extends Omit<AdmissionApplication, "documents"> {
  documents: DeskDocument[]; program: string; offer_status: string; internal_stage: string; tuition_amount: number;
  version: number; next_move: NextMove | null; can_enroll: boolean; history: { from: string | null; to: string; reason: string }[];
}
export interface SeatQuota {
  program_id: number; program: string; code: string; capacity: number; filled: number; enrolled: number; pending: number;
  intakes: { id: number; name: string; academic_year: string; capacity: number; status: string }[];
}
export interface HandoverRow {
  application_id: number; application_no: string; student_member_id: number; name: string; email: string; roll_no: string;
  batch: string; invoice_number: string; invoice_status: string; balance_due: number; enrolled_at: string | null;
}
export interface DirectoryStudent {
  member_id: number; name: string; email: string; roll_no: string; batch_id: number | null; batch: string;
  program_id: number | null; program: string; status: string; hostel: boolean; transport: boolean;
  finance_clearance: "CLEAR" | "DUES"; total_due: number;
}
export interface StudentProfile {
  phone: string; guardian_name: string; guardian_relation: string; guardian_phone: string; guardian_verified: boolean;
  blood_group: string; medical_notes: string; emergency_contact: string;
}
export interface StudentDetail extends DirectoryStudent {
  academic: { attendance_pct: number; latest_term: string; sgpa: number; cgpa: number; result_status: string };
  profile: StudentProfile; documents: { label: string; status: string }[];
}
export interface ImportReportRow { row: number; email: string; ok: boolean; problems: string[] }
export interface ImportResult {
  rows: number; valid: number; invalid: number; report: ImportReportRow[];
  created: { member_id: number; email: string; roll_no: string; temporary_password: string }[];
}
export type RequestStatus = "SUBMITTED" | "IN_REVIEW" | "READY" | "REJECTED";
export interface ServiceRequest {
  id: number; student_member_id: number; student: string; request_type: string; purpose: string; details: string;
  status: RequestStatus; remark: string; document_url: string | null; created_at: string | null; next: RequestStatus[];
}
export interface PromotionResult { moving: number; detained: number; source: string; target: string; dry_run: boolean }
export interface AlumniRow {
  member_id: number; name: string; admission_number: string; status: string; joined_on: string; completed_on: string | null; exit_reason: string;
}
export interface Department { id: number; code: string; name: string; head_member_id: number | null; status: string }
export interface StaffRow {
  id: number; emp_code: string; name: string; email: string; phone: string; department_id: number | null; designation: string;
  staff_type: "TEACHING" | "NON_TEACHING"; role_key: string; assigned_course_ids: number[]; max_weekly_hours: number;
  status: "ACTIVE" | "ON_LEAVE" | "INACTIVE"; member_role: string;
}
export interface WorkloadRow {
  member_id: number; name: string; weekly_hours: number; max_weekly_hours: number; over_cap: boolean; periods: number;
  batch_ids: number[]; batches: string[]; course_ids: number[]; courses: string[];
}
export interface LeaveRow {
  id: number; member_id: number; teacher: string; type: string; starts_on: string; ends_on: string; days: number; note: string;
  status: string; decision_note: string; nominated_substitutes: string[];
  affected_slots: { id: number; day_of_week: number; period_no: number; batch_id: number; room_no: string; substitute: string }[];
}
export interface ProgramRow { id: number; name: string; code: string; level: string; department: string; duration_months: number; status: "draft" | "active" | "archived" }
