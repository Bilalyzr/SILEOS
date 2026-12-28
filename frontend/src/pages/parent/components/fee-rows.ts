/** One row per unpaid installment or invoice, across the children in scope. */
import type { ChildFees, ParentChild } from "@/types/parent";

export interface FeeRow {
  key: string;
  child: ParentChild;
  head: string;
  item: string;
  dueOn: string;
  balance: number;
  overdue: boolean;
  /** Set when the row can be paid online; finance-desk invoices have none. */
  pay?: { assignmentId: number; installmentId: number };
  /** Why there is no Pay Now button. */
  why?: string;
}

const headOf = (text: string) => (/hostel|mess/i.test(text) ? "Hostel" : /transport|bus/i.test(text) ? "Transport" : /exam/i.test(text) ? "Exam" : "Tuition");

export function feeRows(child: ParentChild, fees: ChildFees): FeeRow[] {
  const canPay = fees.canPayFees && fees.onlinePayments;
  const why = !fees.canPayFees ? "You are not allowed to pay these fees" : "Online payment is switched off";
  const tuition = fees.accounts
    .filter((a) => a.status !== "cancelled")
    .flatMap((a) =>
      a.installments.filter((i) => i.balance > 0).map((i): FeeRow => ({
        key: `t-${a.id}-${i.id}`, child, head: headOf(a.plan.name), item: `${a.plan.name} · ${i.name}`, dueOn: i.due_on,
        balance: i.balance, overdue: i.status === "overdue", pay: canPay ? { assignmentId: a.id, installmentId: i.id } : undefined, why,
      })),
    );
  const invoices = fees.invoices.filter((v) => v.balance > 0).map((v): FeeRow => ({
    key: `f-${v.id}`, child, head: headOf(v.source), item: [v.number, v.term].filter(Boolean).join(" · "), dueOn: v.due_on,
    balance: v.balance, overdue: v.overdue, why: "Pay at the fee office",
  }));
  return [...tuition, ...invoices].sort((a, b) => a.dueOn.localeCompare(b.dueOn));
}
