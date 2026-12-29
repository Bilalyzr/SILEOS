/** Parent portal payloads (/api/v1/parent). */
export type GuardianRelation = "FATHER" | "MOTHER" | "GUARDIAN";

export interface ParentChild {
  student_id: number;
  name: string;
  institution_id: number;
  institution_name: string;
  relation: GuardianRelation;
  is_primary_contact: boolean;
  can_approve_gate_pass: boolean;
  can_pay_fees: boolean;
  suspended: boolean;
  modules: Record<"finance" | "hostel" | "transport" | "exams" | "notices", boolean>;
  batches: string[];
  program?: string;
  blood_group?: string;
  other_guardians?: { name: string; relation: GuardianRelation; phone: string }[];
  roll_no?: string;
  mentor?: { name: string; email: string } | null;
  hosteller?: boolean;
  rides_bus?: boolean;
}

export interface SubjectAttendance {
  course_id: number;
  course_code: string;
  course_name: string;
  total_sessions: number;
  attended_sessions: number;
  percentage: number;
  od_excused_sessions?: number;
  classes_needed?: number;
}

export interface AttendanceView {
  percent: number;
  recorded: boolean;
  present: number;
  total: number;
  absences_this_month: number;
  below_75: number;
  subjects: SubjectAttendance[];
  records: { day: string; status: string }[];
}

export interface TimetableSlot {
  id: number;
  day_of_week: number;
  period_no: number;
  start_time: string;
  end_time: string;
  course_name: string;
  faculty_name: string | null;
  room_no: string | null;
  status: string;
}

export interface EnrolledCourse {
  id: number;
  course_id: number;
  course_code: string;
  title: string;
  faculty_name: string | null;
  syllabus_total_units: number;
  syllabus_completed_units: number;
  syllabus_pct: number;
}

export interface ChildAssignment {
  id: number;
  title: string;
  due_at: string;
  max_marks: number;
  submission: { status: string; marks_obtained: number | null; faculty_feedback: string | null; needs_revision: boolean } | null;
}

export interface LeaveEntry {
  id: number;
  leave_type: "MEDICAL" | "PERSONAL" | "ON_DUTY_EVENT";
  from_date: string;
  to_date: string;
  reason: string;
  attachment_url: string | null;
  proof_file?: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  review_remark: string;
}
export type LeaveBody = Pick<LeaveEntry, "leave_type" | "from_date" | "to_date" | "reason" | "attachment_url">;

export interface ChildExam {
  id: number;
  name: string;
  papers: { subject: string; starts_at: string; ends_at: string; room: string | null; seat_no?: string; max_marks: number }[];
}

export interface ClassNotice {
  id: number;
  title: string;
  body: string;
  priority: string;
  published_at: string | null;
  attachment_url: string | null;
}

export interface TermResult {
  id: number;
  term_label: string;
  sgpa: number;
  cgpa: number;
  result_status: string;
  published_at: string | null;
  subjects: { subject: string; marks: number | null; max_marks: number; percentage: number; grade?: string; passed: boolean; absent?: boolean; credits?: number }[];
}

export interface ExamReadiness {
  cycle: string | null;
  attendance_pct: number;
  attendance_cleared: boolean;
  finance_cleared: boolean;
  balance_due: number;
  total_owed: number;
  eligible: boolean;
  reasons: string[];
}

export interface Mentoring {
  at_risk: boolean;
  plan: string;
  entries: { id: number; date: string | null; mentor: string; reason: string; notes: string; action_plan: string; follow_up_on: string | null; status: string }[];
}

export interface TermPerformance { term: string; sgpa: number; cgpa: number; percent: number }
export interface ParentAction { type: string; title: string; detail: string; ref_id: number }
export interface ParentTodayItem { type: string; title: string; time: string; detail: string }

export interface ParentDashboardData {
  children: ParentChild[];
  selected_student_id: number;
  institution_id: number;
  kpis: {
    attendance_percent: number;
    attendance_recorded: boolean;
    latest_score: { value: number; kind: "CGPA" | "PERCENT" | "NONE" };
    pending_fee_balance: number;
    urgent_alerts: number;
    today_status?: string;
    score_delta?: number | null;
    fee_overdue?: number;
    finance_enabled?: boolean;
    can_pay_fees?: boolean;
    action_needed?: number;
    actions?: { absent?: number; gate_passes: number; bus_delays: number; unread_notices: number };
  };
  academic_year?: string;
  recent?: ParentAction[];
  alerts: { type: string; message: string }[];
  subject_attendance: SubjectAttendance[];
  term_performance: TermPerformance[];
  pending_actions: ParentAction[];
  today: ParentTodayItem[];
}

export interface FeeTotals { billed: number; paid: number; balance: number; overdue: number }
export interface FeeSummary {
  currency: string;
  totals: FeeTotals;
  children: (FeeTotals & { studentId: number; name: string; institutionId: number; institutionName: string; available: boolean; canPayFees: boolean })[];
}

export interface GatePass {
  id: number;
  kind: string;
  reason: string;
  destination: string;
  leaves_at: string;
  returns_at: string;
  status: string;
  guardian_verified: boolean;
  guardian_decision: "" | "VERIFIED" | "DECLINED";
  guardian_decision_reason: string;
  actual_out_at?: string | null;
  actual_in_at?: string | null;
  is_overdue?: boolean;
}

export interface PickupPerson {
  id: number;
  full_name: string;
  relation: string;
  phone: string;
  id_proof_type: "AADHAAR" | "DRIVING_LICENCE" | "PASSPORT" | "VOTER_ID" | "OTHER";
  id_proof_last4: string;
  photo_url: string | null;
  status: "ACTIVE" | "INACTIVE";
}

export interface PtmSlot {
  id: number;
  teacher_id: number;
  teacher_name: string;
  course_or_role: string;
  date: string;
  start_time: string;
  end_time: string;
  mode: "IN_PERSON" | "ONLINE";
  status: "AVAILABLE" | "BOOKED" | "COMPLETED" | "CANCELLED";
  room_or_link?: string;
  student_id?: number | null;
  agenda?: string;
  summary_notes?: string;
}

export type RecipientRole = "TEACHER" | "HOSTEL" | "TRANSPORT" | "ADMIN";
export interface ParentContact { user_id: number; name: string; role: RecipientRole; title?: string; email?: string }
export interface ThreadMessage { id: number; sender_id: number; sender_role: string; body: string; is_read: boolean; created_at: string }
export interface ParentThread {
  id: number;
  student_id: number;
  student_name: string;
  recipient_user_id: number;
  recipient_name: string;
  recipient_role: RecipientRole;
  subject: string;
  status: "OPEN" | "RESOLVED";
  last_message_at: string;
  unread?: number;
  messages?: ThreadMessage[];
}

export interface ParentNotice {
  id: number;
  title: string;
  body: string;
  category: string;
  priority: "NORMAL" | "IMPORTANT" | "URGENT";
  published_at: string | null;
  attachment_url: string | null;
  attachment_file?: string | null;
  acknowledged_at: string | null;
}

export interface ParentPrefs {
  absent_alert: boolean;
  low_attendance_alert: boolean;
  fee_due_reminder: boolean;
  gate_pass_request: boolean;
  bus_delay_alert: boolean;
  exam_result_published: boolean;
  channels: { in_app: boolean; email: boolean; sms: boolean };
}

export interface FeeInstallment { id: number; name: string; due_on: string; amount_due: number; balance: number; status: "paid" | "due" | "overdue" | "upcoming" }
export interface FeeAccount { id: number; plan: { name: string }; status: string; balance: number; installments: FeeInstallment[] }
export interface FeeInvoice { id: number; number: string; term: string; source: string; balance: number; due_on: string; overdue: boolean }
export interface ChildFees {
  studentId: number;
  canPayFees: boolean;
  onlinePayments: boolean;
  accounts: FeeAccount[];
  invoices: FeeInvoice[];
  totals: FeeTotals;
}
export interface ReceiptRow { kind: "tuition" | "finance"; id: number; number: string; date: string | null; amount: number; mode: string; status: string; head: string }
export interface FeeStatement {
  relief: number;
  receipts: ReceiptRow[];
  ledger: { date: string | null; label: string; amount: number }[];
  concessions: { id: number; type: string; amount: number; reason: string; status: string; date: string | null }[];
  refunds: { id: number; type: string; amount: number; mode: string; status: string; date: string | null }[];
  rebates: { id: number; from_date: string; to_date: string; status: string; credited: number; reason: string }[];
  deposit: { amount: number; held: boolean } | null;
}
export interface OnlineCheckoutStart {
  order: { id: number };
  checkout: { key: string; order_id: string; amount_paise: number; currency: string; name: string; description: string; prefill: { name: string; email: string } };
}
export interface GatewayResult { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }

export interface HostelView {
  resident: boolean;
  can_approve_gate_pass: boolean;
  allocation: { room_number: string | null; block_name: string | null; bed_code: string | null } | null;
  details: { curfew_time: string | null; warden: { name: string; email: string; phone?: string } | null } | null;
  passes: GatePass[];
  roll_calls: { date: string; session: string; status: string }[];
  mess: { menu: { day_of_week: number; breakfast: string; lunch: string; snacks: string; dinner: string }[] } | null;
}
export interface TransportView {
  assigned: boolean;
  route: { id: number; name: string; vehicle_number: string; driver_name: string; driver_phone: string } | null;
  stop: { name: string; pickup_time: string; drop_time: string; landmark?: string } | null;
  pass: { pass_number: string; shift: string; valid_to: string | null; route_code: string; attendant: { name: string; phone: string } | null } | null;
  incidents: { id: number; type: string; severity: string; created_at: string | null }[];
}
export interface RideRequest { id: number; request_type: "stop_change" | "cancellation"; note: string; status: string; reply: string; created_at: string | null }

export interface GuardianProfile { full_name: string; email: string; phone: string; alternate_phone: string; address: string }

export type ParentPeriod = "week" | "term" | "all";
