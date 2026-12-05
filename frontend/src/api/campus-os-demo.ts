/**
 * Demo data for Campus OS previews and component tests. Loaded only when a
 * component is given `demo` and `import.meta.env.DEV` is true, so production
 * builds never include it.
 */
import type {
  AdmissionApplicationFilters,
  AdmissionApplicationListItem,
  AdmissionIntake,
  AdmissionProgram,
  AdmissionSummary,
  CampusOsRole,
  FeeAgingReport,
  FeePlansResponse,
  FeeSummary,
  TodayDashboard,
  TuitionSelfAccounts,
} from "./campus-os";

export function demoToday(role: CampusOsRole, institutionName: string): TodayDashboard {
  const now = new Date();
  const inMinutes = (minutes: number) =>
    new Date(now.getTime() + minutes * 60_000).toISOString();
  const shared = {
    role,
    generated_at: now.toISOString(),
    greeting: "Good morning",
    notices: [
      {
        id: "notice-1",
        title: "Family update is ready",
        detail: "The weekly campus banner can be reviewed before it is shared.",
        tone: "orange" as const,
        href: "/admin/communications",
      },
    ],
  };
  if (role === "student") {
    return {
      ...shared,
      headline: `Make today count at ${institutionName}.`,
      metrics: [
        { key: "classes", label: "Classes today", value: 4, detail: "Next at 10:30 AM", tone: "orange" },
        { key: "tasks", label: "Tasks due", value: 2, detail: "One due today", tone: "warning" },
        { key: "attendance", label: "Attendance", value: "94%", detail: "This term", tone: "success" },
        { key: "progress", label: "Weekly goal", value: "72%", detail: "Keep going", tone: "neutral" },
      ],
      actions: [
        { id: "task-student-assignment", kind: "assignment", title: "Submit the physics lab reflection", detail: "Two questions remain before your work is ready.", priority: "high", status: "open", due_at: inMinutes(360), href: "/dashboard", cta_label: "Continue work" },
        { id: "task-student-review", kind: "practice", title: "Review quadratic equations", detail: "A 12-minute practice set is ready from your last lesson.", priority: "normal", status: "open", href: "/planner", cta_label: "Start practice" },
      ],
      schedule: [
        { id: "class-1", title: "Physics · Motion", kind: "class", starts_at: inMinutes(45), ends_at: inMinutes(105), location: "Lab 2" },
        { id: "class-2", title: "Mathematics", kind: "class", starts_at: inMinutes(150), ends_at: inMinutes(210), location: "Room 204" },
      ],
    };
  }
  if (role === "teacher") {
    return {
      ...shared,
      headline: `Your teaching day at ${institutionName}, arranged by priority.`,
      metrics: [
        { key: "classes", label: "Classes today", value: 5, detail: "Two labs", tone: "orange" },
        { key: "grading", label: "Needs grading", value: 18, detail: "Across three courses", tone: "warning" },
        { key: "support", label: "Need support", value: 6, detail: "Learning signals", tone: "danger" },
        { key: "attendance", label: "Attendance saved", value: "3/5", detail: "Two classes remain", tone: "success" },
      ],
      actions: [
        { id: "task-teacher-attendance", kind: "attendance", title: "Record attendance for Class 10 A", detail: "The class ended 18 minutes ago.", priority: "urgent", status: "open", due_at: inMinutes(-18), href: "/institutions", cta_label: "Take attendance" },
        { id: "task-teacher-grading", kind: "grading", title: "Grade 12 new submissions", detail: "Students are waiting for feedback on Algebra II.", priority: "high", status: "open", href: "/instructor/grading", cta_label: "Open grading" },
      ],
      schedule: [
        { id: "teacher-class-1", title: "Class 10 A · Physics", kind: "class", starts_at: inMinutes(-80), ends_at: inMinutes(-20), location: "Lab 2" },
        { id: "teacher-class-2", title: "Class 11 B · Physics", kind: "class", starts_at: inMinutes(35), ends_at: inMinutes(95), location: "Lab 1" },
      ],
    };
  }
  return {
    ...shared,
    headline: `${institutionName} is moving. Here is what needs you today.`,
    metrics: [
      { key: "attendance", label: "Attendance today", value: "91%", detail: "842 of 925 recorded", tone: "success", trend: "+2.4%" },
      { key: "admissions", label: "Admission actions", value: 14, detail: "Three overdue", tone: "warning" },
      { key: "fees", label: "Fees overdue", value: "₹2.8L", detail: "41 student accounts", tone: "danger" },
      { key: "messages", label: "Messages delivered", value: "96%", detail: "Last 24 hours", tone: "orange" },
    ],
    actions: [
      { id: "task-admin-admission", kind: "admission", title: "Review three completed applications", detail: "All required documents have been verified.", priority: "urgent", status: "open", due_at: inMinutes(120), href: "/institutions", cta_label: "Review applications", owner_name: "Admissions office" },
      { id: "task-admin-fees", kind: "fees", title: "Approve the September reminder", detail: "A consented WhatsApp audience of 41 families is ready.", priority: "high", status: "open", href: "/admin/communications", cta_label: "Review reminder", owner_name: "Finance office" },
      { id: "task-admin-attendance", kind: "attendance", title: "Follow up on attendance anomalies", detail: "Six learners crossed the support threshold this week.", priority: "normal", status: "open", href: "/institutions", cta_label: "View learners" },
    ],
    schedule: [
      { id: "admin-event-1", title: "Admissions stand-up", kind: "meeting", starts_at: inMinutes(30), ends_at: inMinutes(60), location: "Admin room" },
      { id: "admin-event-2", title: "Parent orientation", kind: "event", starts_at: inMinutes(300), ends_at: inMinutes(390), location: "Auditorium" },
    ],
  };
}

export const demoApplications: AdmissionApplicationListItem[] = [
  { id: 101, application_number: "APP-2026-0101", full_name: "Ananya Iyer", email: "ananya.iyer@example.edu", phone: "+919876543210", program_id: 1, program_name: "B.Sc. Computer Science", intake_id: 1, intake_name: "2026–27 Main Intake", stage: "screening", offer_status: "none", source: "website", owner_member_id: 12, enrollment_member_id: null, submitted_at: "2026-09-09T09:30:00Z", updated_at: "2026-09-10T11:15:00Z", version: 2 },
  { id: 102, application_number: "APP-2026-0102", full_name: "Kabir Mehta", email: "kabir.mehta@example.edu", phone: "+919765432109", program_id: 2, program_name: "B.Com.", intake_id: 2, intake_name: "2026–27 Main Intake", stage: "documents", offer_status: "none", source: "referral", owner_member_id: null, enrollment_member_id: null, submitted_at: "2026-09-08T07:20:00Z", updated_at: "2026-09-10T08:05:00Z", version: 1 },
  { id: 103, application_number: "APP-2026-0103", full_name: "Meera Nair", email: "meera.nair@example.edu", phone: "+91 99887 77665", program_id: 1, program_name: "B.Sc. Computer Science", intake_id: 1, intake_name: "2026–27 Main Intake", stage: "offered", offer_status: "issued", source: "open_day", owner_member_id: 12, enrollment_member_id: null, submitted_at: "2026-09-04T12:00:00Z", updated_at: "2026-09-09T16:40:00Z", version: 4 },
  { id: 104, application_number: "APP-2026-0104", full_name: "Rohan Das", email: "rohan.das@example.edu", phone: "+91 91234 56789", program_id: 3, program_name: "B.A. Economics", intake_id: 3, intake_name: "2026–27 Main Intake", stage: "enrolled", offer_status: "accepted", source: "website", owner_member_id: 14, enrollment_member_id: 304, submitted_at: "2026-08-28T10:10:00Z", updated_at: "2026-09-08T10:30:00Z", version: 6 },
];

export const demoPrograms: AdmissionProgram[] = [
  { id: 1, name: "B.Sc. Computer Science", code: "BSC-CS", level: "undergraduate", department: "Computer Science", duration_months: 36, status: "active", created_at: "2026-06-01T00:00:00Z" },
  { id: 2, name: "B.Com.", code: "BCOM", level: "undergraduate", department: "Commerce", duration_months: 36, status: "active", created_at: "2026-06-01T00:00:00Z" },
  { id: 3, name: "B.A. Economics", code: "BA-ECO", level: "undergraduate", department: "Economics", duration_months: 36, status: "active", created_at: "2026-06-01T00:00:00Z" },
];

export const demoIntakes: AdmissionIntake[] = demoPrograms.map((program) => ({
  id: program.id,
  program_id: program.id,
  program_name: program.name,
  name: "2026–27 Main Intake",
  academic_year: "2026–27",
  starts_on: "2026-07-01",
  closes_on: "2026-11-30",
  capacity: program.id === 1 ? 120 : 80,
  status: "open",
  batch_id: null,
  applications: program.id === 1 ? 64 : 31,
  enrolled: program.id === 1 ? 28 : 18,
  available: (program.id === 1 ? 120 : 80) - (program.id === 1 ? 28 : 18),
}));

export function demoAdmissionSummary(): AdmissionSummary {
  return {
    counts: { total: 142, active: 97, offered: 26, admitted: 21, enrolled: 45, rejected: 5, withdrawn: 3 },
    stage_counts: [
      { stage: "submitted", count: 24 },
      { stage: "documents", count: 18 },
      { stage: "screening", count: 29 },
      { stage: "interview", count: 12 },
      { stage: "offered", count: 26 },
      { stage: "enrolled", count: 45 },
    ],
    offer_counts: [{ status: "issued", count: 26 }, { status: "accepted", count: 21 }],
    tasks: { open: 17, overdue: 3, due_soon: 8 },
    intakes: demoIntakes,
    recent_applications: demoApplications,
  };
}

export const demoFeeSummary: FeeSummary = {
  as_of: "2026-09-11",
  currency: "INR",
  mixed_currency: false,
  totals: { assessed: 7850000, discounts: 310000, waivers: 85000, paid: 6125000, outstanding: 1330000, overdue: 284000, due_today: 76000, due_next_30_days: 621000 },
  accounts: { total: 412, with_balance: 128, overdue: 41 },
  aging: { current: 1046000, days_1_30: 168000, days_31_60: 71000, days_61_90: 29000, days_91_plus: 16000 },
};

export const demoFeeAging: FeeAgingReport = {
  as_of: "2026-09-11",
  rows: [
    { assignment_id: 401, student_member_id: 301, student_user_id: 901, student_name: "Arjun Rao", plan_name: "Grade 11 · 2026–27", currency: "INR", outstanding: 42000, overdue: 18000, oldest_due_on: "2026-08-10", aging: { current: 24000, days_1_30: 18000, days_31_60: 0, days_61_90: 0, days_91_plus: 0 } },
    { assignment_id: 402, student_member_id: 302, student_user_id: 902, student_name: "Diya Shah", plan_name: "Grade 10 · 2026–27", currency: "INR", outstanding: 36500, overdue: 12500, oldest_due_on: "2026-07-31", aging: { current: 24000, days_1_30: 0, days_31_60: 12500, days_61_90: 0, days_91_plus: 0 } },
    { assignment_id: 403, student_member_id: 303, student_user_id: 903, student_name: "Vivaan Singh", plan_name: "Grade 12 · 2026–27", currency: "INR", outstanding: 28000, overdue: 9000, oldest_due_on: "2026-08-22", aging: { current: 19000, days_1_30: 9000, days_31_60: 0, days_61_90: 0, days_91_plus: 0 } },
  ],
};

export const demoFeePlans: FeePlansResponse = {
  items: [
    { id: 501, name: "Grade 11 · 2026–27", academic_year: "2026–27", currency: "INR", status: "published", description: "Annual tuition and campus services", total_amount: 96000, components: [{ id: 1, code: "TUITION", name: "Tuition", amount: 84000 }, { id: 2, code: "LAB", name: "Laboratory", amount: 12000 }], installments: [{ id: 1, name: "Term 1", sequence: 1, due_on: "2026-07-10", amount: 48000 }, { id: 2, name: "Term 2", sequence: 2, due_on: "2026-12-10", amount: 48000 }], created_at: "2026-06-12T00:00:00Z" },
    { id: 502, name: "Grade 10 · 2026–27", academic_year: "2026–27", currency: "INR", status: "published", description: "Annual tuition", total_amount: 84000, components: [{ id: 3, code: "TUITION", name: "Tuition", amount: 84000 }], installments: [{ id: 3, name: "Term 1", sequence: 1, due_on: "2026-07-10", amount: 42000 }, { id: 4, name: "Term 2", sequence: 2, due_on: "2026-12-10", amount: 42000 }], created_at: "2026-06-12T00:00:00Z" },
  ],
};

export const demoSelfAccounts: TuitionSelfAccounts = {
  student: { member_id: 301, user_id: 901, name: "Arjun Rao", email: "arjun.rao@example.edu" },
  assignments: [
    {
      id: 401,
      institution_id: 1,
      student: { member_id: 301, user_id: 901, name: "Arjun Rao", email: "arjun.rao@example.edu" },
      plan: { id: 501, name: "Grade 11 · 2026–27", academic_year: "2026–27" },
      currency: "INR",
      status: "active",
      assigned_on: "2026-06-20",
      note: "",
      gross_amount: 96000,
      discounts_total: 6000,
      waivers_total: 0,
      paid_total: 48000,
      balance: 42000,
      installments: [
        { id: 1, name: "Term 1", sequence: 1, due_on: "2026-07-10", amount_due: 48000, credited: 48000, balance: 0, status: "paid" },
        { id: 2, name: "Term 2", sequence: 2, due_on: "2026-12-10", amount_due: 42000, credited: 0, balance: 42000, status: "upcoming" },
      ],
      payments: [
        { id: 1, amount: 48000, paid_at: "2026-07-08T09:30:00Z", method: "upi", reference: "UPI-842019", note: "", status: "posted", receipt: { id: 1, receipt_number: "REC-2026-0048", issued_at: "2026-07-08T09:30:00Z" }, received_by: null, verification: { status: "not_required", verified_by: null, verified_at: null, note: "" } },
      ],
      adjustments: [
        { id: 1, kind: "discount", amount: 6000, reason: "Merit scholarship", installment_id: 2, status: "posted", created_at: "2026-06-22T08:00:00Z" },
      ],
    },
  ],
};

export function demoApplicationPage(filters: AdmissionApplicationFilters) {
  const search = filters.search?.trim().toLowerCase() ?? "";
  const matching = demoApplications.filter(
    (item) =>
      (!search ||
        `${item.full_name} ${item.email} ${item.application_number}`.toLowerCase().includes(search)) &&
      (!filters.stage || item.stage === filters.stage) &&
      (!filters.intake_id || item.intake_id === filters.intake_id),
  );
  const offset = filters.offset ?? 0;
  const limit = filters.limit ?? 25;
  return { items: matching.slice(offset, offset + limit), total: matching.length, limit, offset };
}
