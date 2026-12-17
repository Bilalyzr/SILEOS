/**
 * financeService — strongly typed adapters for the Campus OS finance ledger
 * engine (Phase F1). Mirrors `backend/app/schemas/campus_finance.py`.
 * The ledger is append-only server-side; every posting re-derives invoice
 * balances atomically.
 */
import { api } from "../api/axios";

// ---------------------------------------------------------------- types

export type PaymentMode = "CASH" | "UPI" | "CARD" | "BANK_TRANSFER" | "CHEQUE_DD" | "ONLINE_GATEWAY";
export type InvoiceStatus = "DRAFT" | "ISSUED" | "PARTIALLY_PAID" | "PAID" | "OVERDUE" | "VOIDED";
export type SourceModule = "ACADEMICS" | "ADMISSIONS" | "HOSTEL" | "TRANSPORT" | "MANUAL";

export interface FeeHead {
  id: number;
  code: string;
  name: string;
  category: string;
  is_refundable: boolean;
  is_recurring: boolean;
}

export interface InvoiceLineItem {
  feeHeadId?: number;
  description: string;
  amount: number;
}

export interface StudentInvoice {
  id: number;
  invoice_number: string;
  student_member_id: number;
  academic_year: string;
  term_label: string;
  line_items: InvoiceLineItem[];
  gross_amount: number;
  concession_amount: number;
  late_fee_amount: number;
  net_payable: number;
  paid_amount: number;
  balance_due: number;
  due_date: string;
  status: InvoiceStatus;
  source_module: SourceModule;
}

export interface InvoiceAllocation {
  invoiceId: number;
  amount: number;
}

export interface PaymentReceipt {
  id: number;
  receipt_number: string;
  student_member_id: number;
  invoice_allocations: InvoiceAllocation[];
  total_amount: number;
  payment_mode: PaymentMode;
  transaction_ref: string;
  cheque?: { cheque_no: string; bank: string; date?: string | null } | null;
  status: "POSTED" | "PENDING_CLEARANCE" | "REVERSED";
  collected_at?: string | null;
}

export interface StudentClearance {
  total_due: number;
  hostel_due: number;
  transport_due: number;
  exam_fee_cleared: boolean;
  hostel_cleared: boolean;
}

export interface MyConcession {
  id: number;
  invoice_id: number | null;
  request_type: string;
  amount: number;
  reason: string;
  status: string;
  created_at: string | null;
}

export interface MyRefund {
  id: number;
  refund_type: string;
  amount: number;
  payout_mode: string;
  status: string;
  created_at: string | null;
}

export interface MyFinance {
  invoices: StudentInvoice[];
  receipts: PaymentReceipt[];
  clearance: StudentClearance;
  concessions?: MyConcession[];
  refunds?: MyRefund[];
}

// ---------------------------------------------------------------- F2 types

export interface StudentSearchRow {
  member_id: number;
  user_id: number;
  full_name: string;
  email: string;
  phone: string;
  admission_number: string;
  department: string;
}

export interface ReceiptRow extends PaymentReceipt {
  collected_at: string | null;
  collected_by: number;
  collected_by_name: string;
}

export interface ReminderResult {
  id: number | null;
  status: "SENT" | "FAILED" | "SKIPPED";
  detail: string;
}

export interface BulkReminderResult {
  sent: number;
  skipped: number;
  failed: number;
}

export interface FinanceFollowUp {
  id: number;
  invoice_id: number;
  student_member_id: number;
  follow_up_date: string;
  promised_amount: number | null;
  remark: string;
  created_at: string | null;
}

export interface DefaulterRow {
  student_member_id: number;
  student_name: string;
  department: string;
  total_overdue: number;
  hostel_due: number;
  transport_due: number;
  hostel_hold: boolean;
  exam_hold: boolean;
  oldest_due_age_days: number;
  invoice_count: number;
  last_reminder_at: string | null;
  follow_up_count: number;
}

export interface CounterBatch {
  id: number;
  closing_date: string;
  system_totals: Record<string, number>;
  physical_cash_counted: number;
  variance: number;
  notes: string;
  closed_at: string | null;
}

// ---------------------------------------------------------------- F3 types

export interface FeeHead {
  id: number;
  code: string;
  name: string;
  category: string;
  is_refundable: boolean;
  is_recurring: boolean;
}

export interface FeeStructure {
  id: number;
  academic_year: string;
  program_or_grade: string;
  batch_id: number | null;
  items: InvoiceLineItem[];
  installments: { label: string; due_date: string; amount: number }[];
  late_fee_grace_days: number;
  late_fee_type: "FLAT" | "DAILY";
  late_fee_amount: number;
  late_fee_max_cap: number | null;
}

export interface ScholarshipScheme {
  id: number;
  name: string;
  scheme_type: "PERCENTAGE" | "FLAT";
  value: number;
  applicable_fee_heads: number[];
  max_beneficiaries: number | null;
  created_at: string | null;
}

export interface ConcessionRequestRow {
  id: number;
  student_member_id: number;
  invoice_id: number | null;
  request_type: "SCHOLARSHIP" | "WAIVER" | "LATE_FEE_WAIVER" | "MESS_REBATE";
  amount: number;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  requested_by: number;
  reviewed_by: number | null;
  created_at: string | null;
}

export interface RefundRequestRow {
  id: number;
  student_member_id: number;
  refund_type: "SECURITY_DEPOSIT" | "EXCESS_PAYMENT" | "WITHDRAWAL_REFUND";
  amount: number;
  payout_mode: PaymentMode;
  bank_ref: string;
  status: "PENDING" | "APPROVED" | "PAID" | "REJECTED";
  requested_by: number;
  approved_by: number | null;
  created_at: string | null;
}

export interface InvoiceDetail extends StudentInvoice {
  concessions: {
    id: number;
    request_type: string;
    amount: number;
    status: string;
    reason: string;
    created_at: string | null;
  }[];
  receipts: PaymentReceipt[];
  ledger: {
    id: number;
    entry_type: string;
    category: string;
    amount: number;
    running_balance: number;
    reference_no: string;
    remarks: string;
    created_at: string | null;
  }[];
}

export interface BulkBillingPreviewResponse {
  structure_id: number;
  structure_name: string;
  term_label: string;
  installment_label: string;
  due_date: string | null;
  eligible_count: number;
  skipped_duplicate_count: number;
  total_billing_value: number;
  preview: {
    student_member_id: number;
    student_name: string;
    gross: number;
    concession: number;
    net: number;
  }[];
}

export interface BulkBillingGenerateResponse {
  created: number;
  skipped_duplicates: number;
}

export interface SyncLogRow {
  id: number;
  source_module: "ADMISSIONS" | "HOSTEL" | "TRANSPORT" | "EXAMS" | "MANUAL";
  source_ref: string;
  student_member_id: number;
  invoice_id: number | null;
  status: "PENDING" | "GENERATED" | "FAILED" | "SKIPPED_DUPLICATE";
  error: string;
  payload: Record<string, unknown>;
  created_at: string | null;
  generated_at: string | null;
}

// ---------------------------------------------------------------- F4 types

export interface FinanceVendor {
  id: number;
  name: string;
  category: string;
  gst_or_tax_id: string;
  contact_phone: string;
  bank_details: string;
  status: "ACTIVE" | "SUSPENDED";
  created_at: string | null;
}

export interface ExpenseRecord {
  id: number;
  voucher_no: string;
  expense_date: string;
  category: string;
  vendor_id: number | null;
  description: string;
  amount: number;
  payment_mode: PaymentMode;
  source_module: "MANUAL" | "TRANSPORT" | "HOSTEL";
  approval_status: "PENDING" | "APPROVED" | "PAID" | "REJECTED";
  approved_by: number | null;
  approved_at: string | null;
  paid_by: number | null;
  paid_at: string | null;
  bank_ref: string;
  created_by: number;
  created_at: string | null;
}

export interface PettyCashRow {
  id: number;
  cashier_id: number;
  date: string;
  opening_float: number;
  cash_outflows: number;
  replenishments: number;
  current_balance: number;
  notes: string;
}

export interface CrossModuleCostFeed {
  transport: { fuel: number; maintenance: number; total: number };
  hostel: { total: number };
  grand_total: number;
}

export interface CollectionRegisterRow {
  date: string;
  receipt_number: string;
  student_member_id: number;
  fee_head: string;
  mode: string;
  amount: number;
}

export interface FeeHeadSummaryRow {
  fee_head: string;
  collected: number;
  pending: number;
  total: number;
}

export interface IncomeExpenseStatement {
  income: number;
  expense: number;
  net_surplus: number;
}

export interface AuditLogRow {
  id: number;
  actor_id: number;
  action: string;
  detail: string;
  created_at: string | null;
}

const root = (institutionId: number) => `/institutions/${institutionId}/finance`;

export const financeService = {
  // Fee configuration
  heads: async (institutionId: number) =>
    (await api.get<FeeHead[]>(`${root(institutionId)}/heads`)).data,
  createHead: async (
    institutionId: number,
    data: { code: string; name: string; category?: string; is_refundable?: boolean; is_recurring?: boolean },
  ) => (await api.post<{ id: number }>(`${root(institutionId)}/heads`, data)).data,
  createStructure: async (institutionId: number, data: Record<string, unknown>) =>
    (await api.post<{ id: number }>(`${root(institutionId)}/structures`, data)).data,

  // Invoices (immutable ledger — balances derive server-side)
  invoices: async (institutionId: number, status?: string, studentMemberId?: number) =>
    (
      await api.get<StudentInvoice[]>(`${root(institutionId)}/invoices`, {
        params: { status, student_member_id: studentMemberId },
      })
    ).data,
  createInvoice: async (
    institutionId: number,
    data: {
      student_member_id: number;
      academic_year: string;
      term_label?: string;
      line_items: InvoiceLineItem[];
      due_date: string;
      source_module?: SourceModule;
    },
  ) => (await api.post<StudentInvoice>(`${root(institutionId)}/invoices`, data)).data,
  voidInvoice: async (institutionId: number, invoiceId: number) =>
    (await api.post<StudentInvoice>(`${root(institutionId)}/invoices/${invoiceId}/void`)).data,

  // Payments + cheque lifecycle + reversal
  recordPayment: async (
    institutionId: number,
    data: {
      student_member_id: number;
      invoice_allocations: InvoiceAllocation[];
      payment_mode: PaymentMode;
      transaction_ref?: string;
      cheque_meta?: { chequeNo: string; bankName: string; chequeDate?: string } | null;
    },
  ) => (await api.post<PaymentReceipt>(`${root(institutionId)}/payments`, data)).data,
  clearCheque: async (institutionId: number, receiptId: number) =>
    (await api.post<PaymentReceipt>(`${root(institutionId)}/payments/${receiptId}/clear`)).data,
  bounceCheque: async (institutionId: number, receiptId: number, bounceFee = 0) =>
    (
      await api.post<PaymentReceipt>(`${root(institutionId)}/payments/${receiptId}/bounce`, null, {
        params: { bounce_fee: bounceFee },
      })
    ).data,
  reverseReceipt: async (institutionId: number, receiptId: number, remarks = "") =>
    (
      await api.post<PaymentReceipt>(`${root(institutionId)}/payments/${receiptId}/reverse`, null, {
        params: { remarks },
      })
    ).data,

  // Concessions & refunds
  createConcession: async (
    institutionId: number,
    data: {
      student_member_id: number;
      invoice_id?: number;
      request_type?: "SCHOLARSHIP" | "WAIVER" | "LATE_FEE_WAIVER" | "MESS_REBATE";
      amount: number;
      reason?: string;
    },
  ) => (await api.post<{ id: number }>(`${root(institutionId)}/concessions`, data)).data,
  approveConcession: async (institutionId: number, requestId: number) =>
    (await api.post<{ id: number; status: string }>(`${root(institutionId)}/concessions/${requestId}/approve`)).data,
  rejectConcession: async (institutionId: number, requestId: number) =>
    (await api.post<{ id: number; status: string }>(`${root(institutionId)}/concessions/${requestId}/reject`)).data,
  createRefund: async (
    institutionId: number,
    data: { student_member_id: number; refund_type?: string; amount: number; payout_mode?: PaymentMode; bank_ref?: string },
  ) => (await api.post<{ id: number }>(`${root(institutionId)}/refunds`, data)).data,
  approveRefund: async (institutionId: number, requestId: number) =>
    (await api.post<{ id: number; status: string }>(`${root(institutionId)}/refunds/${requestId}/approve`)).data,
  payRefund: async (institutionId: number, requestId: number) =>
    (await api.post<{ id: number; status: string }>(`${root(institutionId)}/refunds/${requestId}/pay`)).data,

  // Vendors & expenses
  reviewExpense: async (institutionId: number, expenseId: number, status: "APPROVED" | "REJECTED" | "PAID") =>
    (
      await api.post<{ id: number; approval_status: string }>(
        `${root(institutionId)}/expenses/${expenseId}/review`,
        { status },
      )
    ).data,

  // Counter closing + overdue sweep
  counterClose: async (institutionId: number, data: { closing_date: string; physical_cash_counted: number; notes?: string }) =>
    (
      await api.post<{ id: number; system_totals: Record<string, number>; variance: number }>(
        `${root(institutionId)}/counter-close`,
        data,
      )
    ).data,
  sweepOverdue: async (institutionId: number) =>
    (
      await api.post<{ marked_overdue: number; late_fees_posted: number }>(
        `${root(institutionId)}/overdue-sweep`,
      )
    ).data,

  // Cross-module clearance + student self-service
  studentClearance: async (institutionId: number, studentMemberId: number) =>
    (await api.get<StudentClearance>(`${root(institutionId)}/clearance/${studentMemberId}`)).data,
  myFinance: async (institutionId: number) =>
    (await api.get<MyFinance>(`${root(institutionId)}/my`)).data,

  // Phase F2 — collection desk + defaulters
  searchStudents: async (institutionId: number, q: string) =>
    (await api.get<StudentSearchRow[]>(`${root(institutionId)}/students`, { params: { q } })).data,
  receipts: async (
    institutionId: number,
    filters?: { status?: string; payment_mode?: string; date_from?: string; date_to?: string },
  ) => (await api.get<ReceiptRow[]>(`${root(institutionId)}/receipts`, { params: filters })).data,
  remindInvoice: async (institutionId: number, invoiceId: number, channel: "EMAIL" | "LOG" = "EMAIL") =>
    (await api.post<ReminderResult>(`${root(institutionId)}/invoices/${invoiceId}/remind`, null, { params: { channel } })).data,
  remindBulk: async (institutionId: number, invoiceIds: number[], channel: "EMAIL" | "LOG" = "EMAIL") =>
    (await api.post<BulkReminderResult>(`${root(institutionId)}/reminders`, { invoice_ids: invoiceIds, channel })).data,
  addFollowUp: async (
    institutionId: number,
    invoiceId: number,
    data: { follow_up_date: string; promised_amount?: number; remark: string },
  ) => (await api.post<FinanceFollowUp>(`${root(institutionId)}/invoices/${invoiceId}/follow-ups`, data)).data,
  followUps: async (institutionId: number, invoiceId: number) =>
    (await api.get<FinanceFollowUp[]>(`${root(institutionId)}/invoices/${invoiceId}/follow-ups`)).data,
  dues: async (institutionId: number) =>
    (await api.get<DefaulterRow[]>(`${root(institutionId)}/dues`)).data,
  counterBatches: async (institutionId: number) =>
    (await api.get<CounterBatch[]>(`${root(institutionId)}/counter-batches`)).data,

  // Phase F3 — invoices, scholarships, refunds
  structures: async (institutionId: number) =>
    (await api.get<FeeStructure[]>(`${root(institutionId)}/structures`)).data,
  invoiceDetail: async (institutionId: number, invoiceId: number) =>
    (await api.get<InvoiceDetail>(`${root(institutionId)}/invoices/${invoiceId}`)).data,
  invoicesPaginated: async (
    institutionId: number,
    params: {
      academic_year?: string;
      term_label?: string;
      source_module?: string;
      status?: string;
      batch_id?: number;
      limit?: number;
      offset?: number;
    } = {},
  ) => (await api.get<StudentInvoice[]>(`${root(institutionId)}/invoices`, { params })).data,
  bulkBillingPreview: async (institutionId: number, data: {
    academic_year: string;
    fee_structure_id: number;
    term_label: string;
    installment_label?: string;
    due_date?: string;
  }) => (await api.post<BulkBillingPreviewResponse>(`${root(institutionId)}/bulk-billing/preview`, data)).data,
  bulkBillingGenerate: async (institutionId: number, data: {
    academic_year: string;
    fee_structure_id: number;
    term_label: string;
    installment_label?: string;
    due_date?: string;
  }) => (await api.post<BulkBillingGenerateResponse>(`${root(institutionId)}/bulk-billing/generate`, data)).data,
  createAdhocInvoice: async (institutionId: number, data: {
    student_member_id: number;
    academic_year: string;
    term_label: string;
    line_items: InvoiceLineItem[];
    due_date: string;
    source_module?: SourceModule;
  }) => (await api.post<StudentInvoice>(`${root(institutionId)}/invoices/adhoc`, data)).data,
  syncLogCreate: async (institutionId: number, data: {
    source_module: "ADMISSIONS" | "HOSTEL" | "TRANSPORT" | "EXAMS" | "MANUAL";
    source_ref: string;
    student_member_id: number;
    payload: Record<string, unknown>;
  }) => (await api.post<{ id: number; status: string }>(`${root(institutionId)}/sync-logs`, data)).data,
  syncLogGenerated: async (institutionId: number, syncLogId: number, invoiceId?: number, error?: string) =>
    (await api.post<{ id: number; status: string }>(
      `${root(institutionId)}/sync-logs/${syncLogId}/generated`,
      null,
      { params: { invoice_id: invoiceId, error } }
    )).data,
  syncLogList: async (
    institutionId: number,
    params: { source_module?: string; status?: string; limit?: number } = {},
  ) => (await api.get<SyncLogRow[]>(`${root(institutionId)}/sync-logs`, { params })).data,
  scholarshipSchemeCreate: async (institutionId: number, data: {
    name: string;
    scheme_type: "PERCENTAGE" | "FLAT";
    value: number;
    applicable_fee_heads: number[];
    max_beneficiaries?: number;
  }) => (await api.post<{ id: number; name: string }>(`${root(institutionId)}/scholarships`, data)).data,
  scholarshipSchemeList: async (institutionId: number) =>
    (await api.get<ScholarshipScheme[]>(`${root(institutionId)}/scholarships`)).data,
  concessionsList: async (
    institutionId: number,
    params: { status?: string; request_type?: string } = {},
  ) => (await api.get<ConcessionRequestRow[]>(`${root(institutionId)}/concessions`, { params })).data,
  refundsList: async (
    institutionId: number,
    params: { status?: string; refund_type?: string } = {},
  ) => (await api.get<RefundRequestRow[]>(`${root(institutionId)}/refunds`, { params })).data,

  // Phase F4 — expenses, vendors, reports
  vendors: async (institutionId: number, status?: string) =>
    (await api.get<FinanceVendor[]>(`${root(institutionId)}/vendors`, { params: { status } })).data,
  createVendor: async (institutionId: number, data: {
    name: string; category?: string; gst_or_tax_id?: string; contact_phone?: string;
    bank_details?: string; status?: "ACTIVE" | "SUSPENDED";
  }) => (await api.post<FinanceVendor>(`${root(institutionId)}/vendors`, data)).data,
  updateVendor: async (institutionId: number, vendorId: number, data: {
    name?: string; category?: string; gst_or_tax_id?: string; contact_phone?: string;
    bank_details?: string; status?: "ACTIVE" | "SUSPENDED";
  }) => (await api.post<FinanceVendor>(`${root(institutionId)}/vendors/${vendorId}`, data)).data,
  expenses: async (
    institutionId: number,
    params: {
      date_from?: string; date_to?: string; category?: string; vendor_id?: number;
      approval_status?: string; source_module?: string; limit?: number;
    } = {},
  ) => (await api.get<ExpenseRecord[]>(`${root(institutionId)}/expenses`, { params })).data,
  createExpense: async (institutionId: number, data: {
    expense_date: string; category?: string; vendor_id?: number; description?: string;
    amount: number; payment_mode?: PaymentMode; source_module?: "MANUAL" | "TRANSPORT" | "HOSTEL";
  }) => (await api.post<ExpenseRecord>(`${root(institutionId)}/expenses`, data)).data,
  expenseReview: async (
    institutionId: number, expenseId: number, data: { status: "APPROVED" | "REJECTED"; bank_ref?: string }
  ) => (await api.post<ExpenseRecord>(`${root(institutionId)}/expenses/${expenseId}/review`, data)).data,
  /** Finance pays an expense that management already approved. */
  expensePay: async (institutionId: number, expenseId: number, data: { bank_ref?: string }) =>
    (await api.post<ExpenseRecord>(`${root(institutionId)}/expenses/${expenseId}/pay`, data)).data,
  pettyCashUpsert: async (institutionId: number, data: {
    cashier_id?: number; date: string; opening_float: number; cash_outflows: number;
    replenishments: number; current_balance: number; notes?: string;
  }) => (await api.post<PettyCashRow>(`${root(institutionId)}/petty-cash`, data)).data,
  pettyCashList: async (
    institutionId: number, date_from?: string, date_to?: string
  ) => (await api.get<PettyCashRow[]>(`${root(institutionId)}/petty-cash`, { params: { date_from, date_to } })).data,
  costFeed: async (
    institutionId: number, date_from?: string, date_to?: string
  ) => (await api.get<CrossModuleCostFeed>(`${root(institutionId)}/cost-feed`, { params: { date_from, date_to } })).data,
  collectionRegister: async (institutionId: number, date_from: string, date_to: string) =>
    (await api.post<CollectionRegisterRow[]>(`${root(institutionId)}/reports/collection-register`, { date_from, date_to })).data,
  feeHeadSummary: async (institutionId: number, date_from: string, date_to: string) =>
    (await api.post<FeeHeadSummaryRow[]>(`${root(institutionId)}/reports/fee-head-summary`, { date_from, date_to })).data,
  incomeExpense: async (institutionId: number, date_from: string, date_to: string) =>
    (await api.post<IncomeExpenseStatement>(`${root(institutionId)}/reports/income-expense`, { date_from, date_to })).data,
  auditLog: async (
    institutionId: number,
    params: { date_from?: string; date_to?: string; action_filter?: string; limit?: number } = {},
  ) => (await api.get<AuditLogRow[]>(`${root(institutionId)}/reports/audit-log`, { params })).data,
};
