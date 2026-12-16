/**
 * finance-helpers — enum→tone maps and money/date formatting for the Phase F2
 * collection desk and defaulters pages. Mirrors transport-helpers.ts.
 */
import type { InvoiceStatus, PaymentMode } from "@/services/financeService";

export const INVOICE_STATUS_TONE: Record<string, string> = {
  DRAFT: "neutral",
  ISSUED: "pending",
  PARTIALLY_PAID: "pending",
  PAID: "approved",
  OVERDUE: "rejected",
  VOIDED: "neutral",
};

export const RECEIPT_STATUS_TONE: Record<string, string> = {
  POSTED: "approved",
  PENDING_CLEARANCE: "pending",
  REVERSED: "rejected",
};

export const PAYMENT_MODE_LABEL: Record<PaymentMode, string> = {
  CASH: "Cash",
  UPI: "UPI",
  CARD: "Card",
  BANK_TRANSFER: "Bank Transfer",
  CHEQUE_DD: "Cheque/DD",
  ONLINE_GATEWAY: "Online Gateway",
};

export const AGING_BUCKETS = [
  { key: "all", label: "All Overdue", min: 0, max: Number.POSITIVE_INFINITY },
  { key: "0-30", label: "0–30 Days", min: 0, max: 30 },
  { key: "31-60", label: "31–60 Days", min: 31, max: 60 },
  { key: "61-90", label: "61–90 Days", min: 61, max: 90 },
  { key: "90+", label: "90+ Days", min: 91, max: Number.POSITIVE_INFINITY },
] as const;

export function inBucket(ageDays: number, bucket: (typeof AGING_BUCKETS)[number]): boolean {
  return ageDays >= bucket.min && ageDays <= bucket.max;
}

export function formatInr(amount: number): string {
  return `₹${Number(amount ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function formatDays(days: number): string {
  return `${Math.max(0, Math.round(days ?? 0))}d`;
}

export function invoiceTone(status: InvoiceStatus | string): string {
  return INVOICE_STATUS_TONE[status] ?? "neutral";
}

export function receiptTone(status: string): string {
  return RECEIPT_STATUS_TONE[status] ?? "neutral";
}

export function todayIso(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function daysBetween(fromIso: string, toIso: string = todayIso()): number {
  const from = new Date(`${fromIso}T00:00:00`);
  const to = new Date(`${toIso}T00:00:00`);
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

export function formatCompact(amount: number, opts?: { currency?: "INR" | "USD" }): string {
  const currency = opts?.currency ?? "INR";
  const num = Number(amount ?? 0);
  if (num >= 1e7) return `₹${(num / 1e7).toFixed(1)} Cr`;
  if (num >= 1e5) return `₹${(num / 1e5).toFixed(1)} L`;
  if (num >= 1e3) return `₹${(num / 1e3).toFixed(1)} K`;
  return `₹${num.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

// ---------------------------------------------------------------- F3 additions

export const CONCESSION_TYPE_LABEL: Record<string, string> = {
  SCHOLARSHIP: "Scholarship",
  WAIVER: "Fee Waiver",
  LATE_FEE_WAIVER: "Late-fee Waiver",
  MESS_REBATE: "Mess Rebate",
};

export const REFUND_TYPE_LABEL: Record<string, string> = {
  SECURITY_DEPOSIT: "Security Deposit",
  EXCESS_PAYMENT: "Excess Payment",
  WITHDRAWAL_REFUND: "Withdrawal Refund",
};

export const SOURCE_MODULE_LABEL: Record<string, string> = {
  ACADEMICS: "Academics",
  ADMISSIONS: "Admissions",
  HOSTEL: "Hostel",
  TRANSPORT: "Transport",
  MANUAL: "Manual",
};

export const SYNC_STATUS_TONE: Record<string, string> = {
  PENDING: "pending",
  GENERATED: "approved",
  FAILED: "rejected",
  SKIPPED_DUPLICATE: "neutral",
};

export function formatSyncStatus(status: string): string {
  return status.replace(/_/g, " ");
}

// ---------------------------------------------------------------- F4 additions

export const EXPENSE_CATEGORY_LABEL: Record<string, string> = {
  UTILITIES: "Utilities",
  MAINTENANCE: "Maintenance",
  LAB_SUPPLIES: "Lab Supplies",
  EVENTS: "Events",
  TRANSPORT_FLEET: "Transport Fleet",
  HOSTEL_MESS: "Hostel/Mess",
  PAYROLL_STIPEND: "Payroll/Stipend",
  OTHER: "Other",
};

export const EXPENSE_APPROVAL_TONE: Record<string, string> = {
  PENDING: "pending",
  APPROVED: "approved",
  PAID: "approved",
  REJECTED: "rejected",
};

export function expenseCategoryTone(category: string): string {
  return EXPENSE_APPROVAL_TONE[category] ?? "neutral";
}

export function expenseApprovalTone(status: string): string {
  return EXPENSE_APPROVAL_TONE[status] ?? "neutral";
}
