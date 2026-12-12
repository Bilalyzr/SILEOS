import { formatParam, type ReportFormat } from "./report-format";
import { rangeFromDays } from "@/utils/campus-range";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api } from "./axios";

/**
 * Demo data for tests and local previews only. The `import.meta.env.DEV` guard
 * lets the production build drop the demo module entirely (checked in
 * `campus-os-demo-bundle.test.ts`).
 */
function loadDemo() {
  if (!import.meta.env.DEV) return Promise.reject(new Error("Demo data is not available."));
  return import("./campus-os-demo");
}

export type CampusOsRole =
  | "owner"
  | "admin"
  | "manager"
  | "teacher"
  | "student"
  | "parent"
  | "finance"
  | "warden"
  | "transport"
  | "spoc";

export type CampusTone = "orange" | "success" | "warning" | "danger" | "neutral";

export interface TodayMetric {
  key: string;
  label: string;
  value: string | number;
  detail: string;
  tone: CampusTone;
  trend?: string | null;
}

export type TodayActionStatus = "open" | "done" | "snoozed";
export type TodayActionPriority = "urgent" | "high" | "normal" | "low";

export interface TodayAction {
  id: string;
  kind: string;
  title: string;
  detail: string;
  priority: TodayActionPriority;
  status: TodayActionStatus;
  due_at?: string | null;
  href?: string | null;
  cta_label?: string | null;
  owner_name?: string | null;
}

export interface TodayScheduleItem {
  id: string;
  title: string;
  kind: string;
  starts_at: string;
  ends_at?: string | null;
  location?: string | null;
  href?: string | null;
}

export interface TodayNotice {
  id: string;
  title: string;
  detail: string;
  tone: CampusTone;
  href?: string | null;
}

export interface TodayDashboard {
  role: CampusOsRole;
  generated_at: string;
  greeting: string;
  headline: string;
  metrics: TodayMetric[];
  actions: TodayAction[];
  schedule: TodayScheduleItem[];
  notices: TodayNotice[];
}

export const ADMISSION_STAGES = [
  "draft",
  "submitted",
  "screening",
  "documents",
  "assessment",
  "interview",
  "decision",
  "waitlisted",
  "offered",
  "admitted",
  "rejected",
  "withdrawn",
  "enrolled",
] as const;

export type AdmissionStage = (typeof ADMISSION_STAGES)[number] | string;
export type AdmissionOfferStatus =
  | "none"
  | "draft"
  | "issued"
  | "accepted"
  | "declined"
  | "expired"
  | "revoked";

export interface AdmissionStageCount {
  stage: AdmissionStage;
  count: number;
}

export interface AdmissionOfferCount {
  status: AdmissionOfferStatus;
  count: number;
}

export interface AdmissionIntakeSummary {
  id: number;
  program_id: number;
  name: string;
  program_name: string;
  academic_year: string;
  starts_on: string;
  closes_on: string;
  status: string;
  capacity: number;
  batch_id: number | null;
  applications: number;
  enrolled: number;
  available: number;
}

export interface AdmissionApplicationListItem {
  id: number;
  application_number: string;
  full_name: string;
  email: string;
  phone: string;
  program_id: number;
  program_name: string;
  intake_id: number;
  intake_name: string;
  stage: AdmissionStage;
  offer_status: AdmissionOfferStatus;
  source: string;
  owner_member_id: number | null;
  enrollment_member_id: number | null;
  submitted_at: string;
  updated_at: string;
  version: number;
}

export interface AdmissionSummary {
  counts: {
    total: number;
    active: number;
    offered: number;
    admitted: number;
    enrolled: number;
    rejected: number;
    withdrawn: number;
  };
  stage_counts: AdmissionStageCount[];
  offer_counts: AdmissionOfferCount[];
  tasks: { open: number; overdue: number; due_soon: number };
  intakes: AdmissionIntakeSummary[];
  recent_applications: AdmissionApplicationListItem[];
}

export interface AdmissionProgram {
  id: number;
  name: string;
  code: string;
  level: string;
  department: string;
  duration_months: number;
  status: string;
  created_at: string;
}

export interface AdmissionIntake {
  id: number;
  program_id: number;
  program_name: string;
  name: string;
  academic_year: string;
  starts_on: string;
  closes_on: string;
  capacity: number;
  status: string;
  batch_id: number | null;
  applications: number;
  enrolled: number;
  available: number;
}

export interface AdmissionApplicationsPage {
  items: AdmissionApplicationListItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface CreateAdmissionApplication {
  full_name: string;
  email: string;
  phone?: string;
  program_id: number;
  intake_id: number;
  date_of_birth?: string | null;
  address?: string;
  prior_institution?: string;
  source?: string;
}

export interface FeeMoneyTotals {
  assessed: number;
  discounts: number;
  waivers: number;
  paid: number;
  outstanding: number;
  overdue: number;
  due_today: number;
  due_next_30_days: number;
}

export interface FeeAgingBuckets {
  current: number;
  days_1_30: number;
  days_31_60: number;
  days_61_90: number;
  days_91_plus: number;
}

export interface FeeSummary {
  as_of: string;
  currency: string | null;
  mixed_currency: boolean;
  totals: FeeMoneyTotals;
  accounts: { total: number; with_balance: number; overdue: number };
  aging: FeeAgingBuckets;
}

export interface FeeAgingRow {
  assignment_id: number;
  student_member_id: number;
  student_user_id: number;
  student_name: string;
  plan_name: string;
  currency: string;
  outstanding: number;
  overdue: number;
  oldest_due_on: string | null;
  aging: FeeAgingBuckets;
}

export interface FeeAgingReport {
  as_of: string;
  rows: FeeAgingRow[];
  next_cursor?: number | null;
}

export interface FeeComponent {
  id?: number;
  code: string;
  name: string;
  amount: number;
}

export interface FeeInstallment {
  id?: number;
  name: string;
  sequence?: number;
  due_on: string;
  amount: number;
}

export interface FeePlan {
  id: number;
  name: string;
  academic_year: string;
  currency: string;
  status: string;
  description: string;
  total_amount: number;
  components: FeeComponent[];
  installments: FeeInstallment[];
  created_at: string;
}

export interface FeePlansResponse {
  items: FeePlan[];
}

export interface CreateFeePlan {
  name: string;
  academic_year: string;
  currency?: string;
  description?: string;
  components: Omit<FeeComponent, "id">[];
  installments: Omit<FeeInstallment, "id" | "sequence">[];
}

export interface CreateFeeAssignment {
  student_member_id: number;
  plan_id: number;
  note?: string;
}

export interface RecordFeePayment {
  amount: number;
  paid_at?: string | null;
  method: string;
  reference?: string;
  note?: string;
  received_by_member_id?: number | null;
}

export interface RecordFeeAdjustment {
  kind: "discount" | "waiver";
  amount: number;
  reason: string;
  installment_id?: number | null;
}

export interface TuitionStudent {
  member_id: number;
  user_id: number;
  name: string;
  email: string;
}

export interface TuitionAssignmentPlan {
  id: number;
  name: string;
  academic_year: string;
}

export interface TuitionInstallment {
  id: number;
  name: string;
  sequence: number;
  due_on: string;
  amount_due: number;
  credited: number;
  balance: number;
  status: "paid" | "due" | "overdue" | "upcoming";
}

export interface TuitionPerson {
  id: number;
  name: string;
}

export interface TuitionVerification {
  status: "not_required" | "pending" | "verified";
  verified_by: TuitionPerson | null;
  verified_at: string | null;
  note: string;
}

export interface TuitionPayment {
  id: number;
  amount: number;
  paid_at: string;
  method: string;
  reference: string;
  note: string;
  status: string;
  receipt: { id: number; receipt_number: string; issued_at: string };
  received_by: TuitionPerson | null;
  verification: TuitionVerification;
}

export interface CashDeskRow {
  payment_id: number;
  receipt_id: number;
  receipt_number: string;
  student_name: string;
  plan_name: string;
  amount: number;
  currency: string;
  method: string;
  reference: string;
  paid_at: string;
  status: string;
  received_by: TuitionPerson | null;
  verification: TuitionVerification;
}

export interface CashDesk {
  day: string;
  currency: string;
  rows: CashDeskRow[];
  receivers: { id: number | null; name: string; count: number; total: number; pending: number }[];
  pending_total: number;
  verified_total: number;
  pending_count: number;
  excess_orders: { id: number; student_name: string; excess_amount: number; currency: string; gateway_payment_id: string | null; paid_at: string | null }[];
}

export interface TuitionInvoiceLine {
  installment_id: number;
  name: string;
  due_on: string;
  amount_due: number;
  credited: number;
  balance: number;
}

export interface TuitionInvoice {
  id: number;
  invoice_number: string;
  assignment_id: number;
  installment_id: number | null;
  amount: number;
  currency: string;
  due_on: string;
  status: "open" | "settled";
  lines: TuitionInvoiceLine[];
  issued_at: string;
}

export interface OnlineCheckout {
  key: string;
  order_id: string;
  amount_paise: number;
  currency: string;
  name: string;
  description: string;
  prefill: { name: string; email: string };
}

export interface OnlineOrder {
  id: number;
  assignment_id: number;
  installment_id: number | null;
  status: "created" | "paid" | "paid_excess" | "failed";
  amount: number;
  amount_paise: number;
  currency: string;
  excess_amount: number;
  gateway_order_id: string;
  gateway_payment_id: string | null;
  payment: TuitionPayment | null;
}

export interface OnlineVerifyInput {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface TuitionAdjustment {
  id: number;
  kind: string;
  amount: number;
  reason: string;
  installment_id: number | null;
  status: string;
  created_at: string;
}

export interface TuitionAssignment {
  id: number;
  institution_id: number;
  student: TuitionStudent;
  plan: TuitionAssignmentPlan;
  currency: string;
  status: string;
  assigned_on: string;
  note: string;
  gross_amount: number;
  discounts_total: number;
  waivers_total: number;
  paid_total: number;
  balance: number;
  installments: TuitionInstallment[];
  payments: TuitionPayment[];
  adjustments: TuitionAdjustment[];
}

export interface TuitionSelfAccounts {
  student: TuitionStudent;
  assignments: TuitionAssignment[];
}

export interface AdmissionApplicationFilters {
  search?: string;
  stage?: string;
  offer_status?: string;
  intake_id?: number;
  limit?: number;
  offset?: number;
}

const root = (institutionId: number) => `/institutions/${institutionId}`;

export const campusOsKeys = {
  all: (institutionId: number) => ["campus-os", institutionId] as const,
  today: (institutionId: number, demo = false) =>
    [...campusOsKeys.all(institutionId), "today", { demo }] as const,
  admissions: (institutionId: number) =>
    [...campusOsKeys.all(institutionId), "admissions"] as const,
  admissionSummary: (institutionId: number, demo = false) =>
    [...campusOsKeys.admissions(institutionId), "summary", { demo }] as const,
  applications: (
    institutionId: number,
    filters: AdmissionApplicationFilters,
    demo = false,
  ) =>
    [
      ...campusOsKeys.admissions(institutionId),
      "applications",
      filters,
      { demo },
    ] as const,
  programs: (institutionId: number, demo = false) =>
    [...campusOsKeys.admissions(institutionId), "programs", { demo }] as const,
  intakes: (institutionId: number, demo = false) =>
    [...campusOsKeys.admissions(institutionId), "intakes", { demo }] as const,
  fees: (institutionId: number) =>
    [...campusOsKeys.all(institutionId), "fees"] as const,
  feeSummary: (institutionId: number, asOf: string, demo = false) =>
    [...campusOsKeys.fees(institutionId), "summary", asOf, { demo }] as const,
  feeAging: (institutionId: number, asOf: string, demo = false) =>
    [...campusOsKeys.fees(institutionId), "aging", asOf, { demo }] as const,
  feePlans: (institutionId: number, demo = false) =>
    [...campusOsKeys.fees(institutionId), "plans", { demo }] as const,
  feeSelf: (institutionId: number, studentUserId?: number, demo = false) =>
    [...campusOsKeys.fees(institutionId), "me", studentUserId ?? "self", { demo }] as const,
  cashDesk: (institutionId: number, day: string) =>
    [...campusOsKeys.fees(institutionId), "cash", day] as const,
  onlineStatus: (institutionId: number) =>
    [...campusOsKeys.fees(institutionId), "online-status"] as const,
};

/** Attendance report (owner, admin, teacher): one row per student and batch for the last `days` days, optionally one batch. */
export async function attendanceCsv(institutionId: number, days = 30, batchId?: number, format: ReportFormat = "csv") {
  const { start, end } = rangeFromDays(days);
  return (await api.get<Blob>(`/institutions/${institutionId}/attendance.csv`, { params: { start, end, batch_id: batchId, ...formatParam(format) }, responseType: "blob" })).data;
}

export const campusOsApi = {
  today: async (institutionId: number) =>
    (await api.get<TodayDashboard>(`${root(institutionId)}/today`)).data,
  updateTodayAction: async (
    institutionId: number,
    actionId: string,
    status: TodayActionStatus,
  ) =>
    (
      await api.patch<TodayAction>(
        `${root(institutionId)}/today/actions/${encodeURIComponent(actionId)}`,
        { status },
      )
    ).data,
  admissionSummary: async (institutionId: number) =>
    (
      await api.get<AdmissionSummary>(
        `${root(institutionId)}/admissions/summary`,
      )
    ).data,
  admissionApplications: async (
    institutionId: number,
    filters: AdmissionApplicationFilters,
  ) =>
    (
      await api.get<AdmissionApplicationsPage>(
        `${root(institutionId)}/admissions/applications`,
        { params: filters },
      )
    ).data,
  admissionPrograms: async (institutionId: number) =>
    (
      await api.get<AdmissionProgram[]>(
        `${root(institutionId)}/admissions/programs`,
      )
    ).data,
  admissionIntakes: async (institutionId: number) =>
    (
      await api.get<AdmissionIntake[]>(
        `${root(institutionId)}/admissions/intakes`,
      )
    ).data,
  createAdmissionProgram: async (
    institutionId: number,
    input: {
      name: string;
      code: string;
      level: string;
      department?: string;
      duration_months: number;
      status: string;
    },
  ) =>
    (
      await api.post<AdmissionProgram>(
        `${root(institutionId)}/admissions/programs`,
        input,
      )
    ).data,
  createAdmissionIntake: async (
    institutionId: number,
    input: {
      program_id: number;
      name: string;
      academic_year: string;
      starts_on: string;
      closes_on: string;
      capacity: number;
      status: string;
    },
  ) =>
    (
      await api.post<AdmissionIntake>(
        `${root(institutionId)}/admissions/intakes`,
        input,
      )
    ).data,
  createAdmissionApplication: async (
    institutionId: number,
    input: CreateAdmissionApplication,
  ) =>
    (
      await api.post<AdmissionApplicationListItem>(
        `${root(institutionId)}/admissions/applications`,
        input,
      )
    ).data,
  updateAdmissionStage: async (
    institutionId: number,
    applicationId: number,
    stage: string,
    expectedVersion: number,
    reason = "",
  ) =>
    (
      await api.patch<AdmissionApplicationListItem>(
        `${root(institutionId)}/admissions/applications/${applicationId}/stage`,
        { stage, reason, expected_version: expectedVersion },
      )
    ).data,
  feeSummary: async (institutionId: number, asOf: string) =>
    (
      await api.get<FeeSummary>(`${root(institutionId)}/fees/summary`, {
        params: { as_of: asOf },
      })
    ).data,
  feeAging: async (institutionId: number, asOf: string) =>
    (
      await api.get<FeeAgingReport>(`${root(institutionId)}/fees/aging`, {
        params: { as_of: asOf },
      })
    ).data,
  feePlans: async (institutionId: number) =>
    (
      await api.get<FeePlansResponse>(`${root(institutionId)}/fees/plans`)
    ).data,
  feeSelf: async (institutionId: number, studentUserId?: number) =>
    (
      await api.get<TuitionSelfAccounts>(`${root(institutionId)}/fees/me`, {
        params: { student_user_id: studentUserId },
      })
    ).data,
  createFeePlan: async (institutionId: number, input: CreateFeePlan) =>
    (
      await api.post<FeePlan>(`${root(institutionId)}/fees/plans`, input)
    ).data,
  publishFeePlan: (institutionId: number, planId: number) =>
    api.post(`${root(institutionId)}/fees/plans/${planId}/publish`),
  createFeeAssignment: (institutionId: number, input: CreateFeeAssignment) =>
    api.post(`${root(institutionId)}/fees/assignments`, input),
  recordFeePayment: (
    institutionId: number,
    assignmentId: number,
    input: RecordFeePayment,
    idempotencyKey: string,
  ) =>
    api.post(
      `${root(institutionId)}/fees/assignments/${assignmentId}/payments`,
      input,
      { headers: { "Idempotency-Key": idempotencyKey } },
    ),
  recordFeeAdjustment: (
    institutionId: number,
    assignmentId: number,
    input: RecordFeeAdjustment,
    idempotencyKey: string,
  ) =>
    api.post(
      `${root(institutionId)}/fees/assignments/${assignmentId}/adjustments`,
      input,
      { headers: { "Idempotency-Key": idempotencyKey } },
    ),
  // Fee collection (cash desk, documents, online orders)
  cashDesk: async (institutionId: number, day: string) =>
    (await api.get<CashDesk>(`${root(institutionId)}/fees/cash`, { params: { day } })).data,
  cashDeskCsv: async (institutionId: number, day: string, format: ReportFormat = "csv") =>
    (await api.get<Blob>(`${root(institutionId)}/fees/cash/csv`, { params: { day, ...formatParam(format) }, responseType: "blob" })).data,
  collectionCsv: async (institutionId: number, start: string, end: string, format: ReportFormat = "csv") =>
    (await api.get<Blob>(`${root(institutionId)}/fees/collection.csv`, { params: { start, end, ...formatParam(format) }, responseType: "blob" })).data,
  agingCsv: async (institutionId: number, asOf: string, format: ReportFormat = "csv") =>
    (await api.get<Blob>(`${root(institutionId)}/fees/aging.csv`, { params: { as_of: asOf, ...formatParam(format) }, responseType: "blob" })).data,
  discountsCsv: async (institutionId: number, start: string, end: string, format: ReportFormat = "csv") =>
    (await api.get<Blob>(`${root(institutionId)}/fees/discounts.csv`, { params: { start, end, ...formatParam(format) }, responseType: "blob" })).data,
  statementPdf: async (institutionId: number, assignmentId: number) =>
    (await api.get<Blob>(`${root(institutionId)}/fees/assignments/${assignmentId}/statement.pdf`, { responseType: "blob" })).data,
  verifyPayment: async (institutionId: number, paymentId: number, note: string) =>
    (await api.post<TuitionPayment>(`${root(institutionId)}/fees/payments/${paymentId}/verify`, { note })).data,
  receiptPdf: async (institutionId: number, receiptId: number) =>
    (await api.get<Blob>(`${root(institutionId)}/fees/receipts/${receiptId}/pdf`, { responseType: "blob" })).data,
  createInvoice: async (institutionId: number, assignmentId: number, installmentId: number | null) =>
    (
      await api.post<TuitionInvoice>(`${root(institutionId)}/fees/assignments/${assignmentId}/invoices`, {
        installment_id: installmentId,
      })
    ).data,
  invoicePdf: async (institutionId: number, invoiceId: number) =>
    (await api.get<Blob>(`${root(institutionId)}/fees/invoices/${invoiceId}/pdf`, { responseType: "blob" })).data,
  onlineStatus: async (institutionId: number) =>
    (await api.get<{ ready: boolean }>(`${root(institutionId)}/fees/online/status`)).data,
  createOnlineOrder: async (
    institutionId: number,
    assignmentId: number,
    input: { installment_id: number | null; amount: number | null },
  ) =>
    (
      await api.post<{ order: OnlineOrder; checkout: OnlineCheckout }>(
        `${root(institutionId)}/fees/assignments/${assignmentId}/online-orders`,
        input,
      )
    ).data,
  verifyOnlineOrder: async (institutionId: number, orderId: number, input: OnlineVerifyInput) =>
    (await api.post<OnlineOrder>(`${root(institutionId)}/fees/online-orders/${orderId}/verify`, input)).data,
  reconcileOnlineOrder: async (institutionId: number, orderId: number) =>
    (await api.post<OnlineOrder>(`${root(institutionId)}/fees/online-orders/${orderId}/reconcile`)).data,
};


export function useCampusToday(
  institutionId: number,
  options: { demo?: boolean; role?: CampusOsRole; institutionName?: string } = {},
) {
  const demo = options.demo ?? false;
  return useQuery({
    queryKey: campusOsKeys.today(institutionId, demo),
    queryFn: async () =>
      demo
        ? (await loadDemo()).demoToday(options.role ?? "admin", options.institutionName ?? "your campus")
        : campusOsApi.today(institutionId),
    enabled: institutionId > 0,
  });
}

export function useUpdateTodayAction(institutionId: number, demo = false) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ actionId, status }: { actionId: string; status: TodayActionStatus }) => {
      if (!demo) await campusOsApi.updateTodayAction(institutionId, actionId, status);
      return { actionId, status };
    },
    onSuccess: (_result, variables) => {
      queryClient.setQueriesData<TodayDashboard>(
        { queryKey: campusOsKeys.today(institutionId, demo) },
        (current) =>
          current
            ? {
                ...current,
                actions: current.actions.map((action) =>
                  action.id === variables.actionId
                    ? { ...action, status: variables.status }
                    : action,
                ),
              }
            : current,
      );
      if (!demo) {
        void queryClient.invalidateQueries({
          queryKey: campusOsKeys.today(institutionId, demo),
        });
      }
    },
  });
}

export function useAdmissionSummary(institutionId: number, demo = false) {
  return useQuery({
    queryKey: campusOsKeys.admissionSummary(institutionId, demo),
    queryFn: async () =>
      demo
        ? (await loadDemo()).demoAdmissionSummary()
        : campusOsApi.admissionSummary(institutionId),
    enabled: institutionId > 0,
  });
}

export function useAdmissionApplications(
  institutionId: number,
  filters: AdmissionApplicationFilters,
  demo = false,
) {
  return useQuery({
    queryKey: campusOsKeys.applications(institutionId, filters, demo),
    queryFn: async () => {
      if (!demo) return campusOsApi.admissionApplications(institutionId, filters);
      return (await loadDemo()).demoApplicationPage(filters);
    },
    enabled: institutionId > 0,
    placeholderData: keepPreviousData,
  });
}

export function useAdmissionPrograms(institutionId: number, demo = false) {
  return useQuery({
    queryKey: campusOsKeys.programs(institutionId, demo),
    queryFn: async () =>
      demo ? (await loadDemo()).demoPrograms : campusOsApi.admissionPrograms(institutionId),
    enabled: institutionId > 0,
  });
}

export function useAdmissionIntakes(institutionId: number, demo = false) {
  return useQuery({
    queryKey: campusOsKeys.intakes(institutionId, demo),
    queryFn: async () =>
      demo ? (await loadDemo()).demoIntakes : campusOsApi.admissionIntakes(institutionId),
    enabled: institutionId > 0,
  });
}

export function useFeeSummary(institutionId: number, asOf: string, demo = false) {
  return useQuery({
    queryKey: campusOsKeys.feeSummary(institutionId, asOf, demo),
    queryFn: async () =>
      demo
        ? { ...(await loadDemo()).demoFeeSummary, as_of: asOf }
        : campusOsApi.feeSummary(institutionId, asOf),
    enabled: institutionId > 0 && Boolean(asOf),
  });
}

export function useFeeAging(institutionId: number, asOf: string, demo = false) {
  return useQuery({
    queryKey: campusOsKeys.feeAging(institutionId, asOf, demo),
    queryFn: async () =>
      demo
        ? { ...(await loadDemo()).demoFeeAging, as_of: asOf }
        : campusOsApi.feeAging(institutionId, asOf),
    enabled: institutionId > 0 && Boolean(asOf),
  });
}

export function useFeePlans(institutionId: number, demo = false) {
  return useQuery({
    queryKey: campusOsKeys.feePlans(institutionId, demo),
    queryFn: async () =>
      demo ? (await loadDemo()).demoFeePlans : campusOsApi.feePlans(institutionId),
    enabled: institutionId > 0,
  });
}


export function useFeeSelf(
  institutionId: number,
  studentUserId?: number,
  demo = false,
) {
  return useQuery({
    queryKey: campusOsKeys.feeSelf(institutionId, studentUserId, demo),
    queryFn: async () =>
      demo
        ? (await loadDemo()).demoSelfAccounts
        : campusOsApi.feeSelf(institutionId, studentUserId),
    enabled: institutionId > 0,
  });
}

export function useCashDesk(institutionId: number, day: string, enabled = true) {
  return useQuery({
    queryKey: campusOsKeys.cashDesk(institutionId, day),
    queryFn: () => campusOsApi.cashDesk(institutionId, day),
    enabled: enabled && institutionId > 0 && Boolean(day),
  });
}

export function useOnlineStatus(institutionId: number, enabled = true) {
  return useQuery({
    queryKey: campusOsKeys.onlineStatus(institutionId),
    queryFn: () => campusOsApi.onlineStatus(institutionId),
    enabled: enabled && institutionId > 0,
    staleTime: 5 * 60_000,
  });
}
