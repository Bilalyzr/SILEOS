/** Types and safe formatters for GET /institutions/{id}/finance/my. */
import { format, isValid, parseISO } from "date-fns";
import type { MessRebate, TuitionAccounts, TuitionAssignment } from "./fees-types";

export interface FeeInvoice {
  id: number;
  invoice_number: string;
  term_label: string;
  net_payable: number;
  paid_amount: number;
  balance_due: number;
  due_date: string;
  status: string;
  source_module: string;
}

export interface FeeReceipt {
  id: number;
  receipt_number: string;
  total_amount: number;
  payment_mode: string;
  status: string;
  collected_at: string | null;
}

export interface FeeConcession {
  id: number;
  request_type: string;
  amount: number;
  reason: string;
  status: string;
  created_at: string | null;
}

export interface FeeRefund {
  id: number;
  refund_type: string;
  amount: number;
  payout_mode: string;
  status: string;
  created_at: string | null;
}

export interface FeeClearance {
  total_due: number;
  hostel_due: number;
  transport_due: number;
  exam_fee_cleared: boolean;
  hostel_cleared: boolean;
}

export interface MyFinance {
  invoices: FeeInvoice[];
  receipts: FeeReceipt[];
  clearance: FeeClearance | null;
  concessions: FeeConcession[];
  refunds: FeeRefund[];
}

/** Rupee amount with a safe default for missing or non-numeric values. */
export function inr(value: unknown): string {
  const n = typeof value === "number" && Number.isFinite(value) ? value : 0;
  return `₹${n.toLocaleString("en-IN")}`;
}

export function fmtDate(value: string | null | undefined): string {
  if (!value) return "—";
  const parsed = parseISO(value);
  return isValid(parsed) ? format(parsed, "PP") : "—";
}

export function isOverdue(invoice: FeeInvoice): boolean {
  const due = parseISO(invoice.due_date);
  return invoice.balance_due > 0 && isValid(due) && due.getTime() < Date.now();
}

/** Missing arrays/objects from the API become empty ones. */
export function normalizeFinance(raw: Partial<MyFinance> | null | undefined): MyFinance {
  return {
    invoices: raw?.invoices ?? [],
    receipts: raw?.receipts ?? [],
    clearance: raw?.clearance ?? null,
    concessions: raw?.concessions ?? [],
    refunds: raw?.refunds ?? [],
  };
}

export const label = (s: string | null | undefined) => (s ? s.replace(/_/g, " ").toLowerCase() : "—");

const safe = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** GET fees/me answers {student, assignments}; anything else (empty, malformed) becomes no accounts. */
export function normalizeTuition(raw: unknown): TuitionAccounts {
  const r = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as {
    student?: { member_id?: number } | null;
    assignments?: TuitionAssignment[];
  };
  const assignments = Array.isArray(r.assignments) ? r.assignments : [];
  return {
    memberId: typeof r.student?.member_id === "number" ? r.student.member_id : null,
    assignments: assignments
      .filter((a) => a.status !== "cancelled")
      .map((a) => ({ ...a, installments: a.installments ?? [], payments: a.payments ?? [] })),
  };
}

export function normalizeRebates(raw: unknown): MessRebate[] {
  return Array.isArray(raw) ? (raw as MessRebate[]) : [];
}

export interface FeeTotals { billed: number; paid: number; balance: number; scholarshipCount: number; scholarshipAmount: number }

/** Tuition is the primary ledger; the finance ledger (invoices, concessions) is added when it holds rows. */
export function mergeTotals(tuition: TuitionAccounts, finance: MyFinance | undefined): FeeTotals {
  const t = tuition.assignments;
  const sumT = (pick: (a: TuitionAssignment) => number) => t.reduce((acc, a) => acc + safe(pick(a)), 0);
  const inv = (finance?.invoices ?? []).filter((i) => i.status !== "VOIDED");
  const sumF = (pick: (i: FeeInvoice) => number) => inv.reduce((acc, i) => acc + safe(pick(i)), 0);
  const approved = (finance?.concessions ?? []).filter((c) => c.status === "APPROVED");
  const adjustments = sumT((a) => a.discounts_total) + sumT((a) => a.waivers_total);
  return {
    billed: sumT((a) => a.gross_amount - a.discounts_total - a.waivers_total) + sumF((i) => i.net_payable),
    paid: sumT((a) => a.paid_total) + sumF((i) => i.paid_amount),
    balance: sumT((a) => a.balance) + sumF((i) => i.balance_due),
    scholarshipCount: approved.length + (adjustments > 0 ? 1 : 0),
    scholarshipAmount: adjustments + approved.reduce((acc, c) => acc + safe(c.amount), 0),
  };
}
