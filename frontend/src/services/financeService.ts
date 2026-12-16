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
}

export interface StudentClearance {
  total_due: number;
  hostel_due: number;
  transport_due: number;
  exam_fee_cleared: boolean;
  hostel_cleared: boolean;
}

export interface MyFinance {
  invoices: StudentInvoice[];
  receipts: PaymentReceipt[];
  clearance: StudentClearance;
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
  createVendor: async (institutionId: number, data: { name: string; category?: string; gst_or_tax_id?: string; contact_phone?: string }) =>
    (await api.post<{ id: number }>(`${root(institutionId)}/vendors`, data)).data,
  createExpense: async (
    institutionId: number,
    data: { expense_date: string; category?: string; vendor_id?: number; description?: string; amount: number; payment_mode?: PaymentMode; source_module?: "MANUAL" | "TRANSPORT" | "HOSTEL" },
  ) => (await api.post<{ id: number; voucher_no: string; approval_status: string }>(`${root(institutionId)}/expenses`, data)).data,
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
};
