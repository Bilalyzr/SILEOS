/** One tuition fee account: totals by fee head (plan), installments with Pay, payments with receipts. */
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { fmtDate, inr, label } from "./fees-helpers";
import type { TuitionAssignment, TuitionInstallment } from "./fees-types";
import { PdfButton } from "./PdfButton";

interface Props {
  iid: number;
  account: TuitionAssignment;
  online: { ready: boolean; checking: boolean };
  busyKey: string | null;
  onPay: (assignmentId: number, installmentId: number | null, key: string) => void;
}

function PayButton({ amount, busy, disabled, onClick, children }: { amount: number; busy: boolean; disabled: boolean; onClick: () => void; children?: React.ReactNode }) {
  return (
    <Button type="button" size="sm" disabled={disabled || busy} onClick={onClick} aria-label={`Pay ${inr(amount)} online`}>
      {busy && <Loader2 size={14} className="mr-1.5 animate-spin" />}
      {children ?? `Pay ${inr(amount)}`}
    </Button>
  );
}

export function TuitionAccountCard({ iid, account: a, online, busyKey, onPay }: Props) {
  const anyBusy = busyKey !== null;
  const canPay = online.ready && !anyBusy;
  const open = a.installments.filter((i) => i.balance > 0);
  const base = `/institutions/${iid}`;
  const tone = (i: TuitionInstallment) => (i.status === "overdue" ? "text-rose-600" : "text-ink-900");
  return (
    <section className="rounded-xl border border-ink-900/10 bg-white p-4" data-testid="tuition-account">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-ink-900">{a.plan.name}</h3>
          <p className="text-xs text-ink-500">Academic year {a.plan.academic_year || "—"} · {label(a.status)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PdfButton path={`${base}/fees/assignments/${a.id}/statement.pdf`} filename={`fee-statement-${a.id}.pdf`}>Statement</PdfButton>
          {a.balance > 0 && (
            <PayButton amount={a.balance} busy={busyKey === `a${a.id}`} disabled={!canPay} onClick={() => onPay(a.id, null, `a${a.id}`)}>
              Pay full balance {inr(a.balance)}
            </PayButton>
          )}
        </div>
      </div>
      <dl className="mb-4 grid gap-3 text-sm sm:grid-cols-4">
        {([["Billed", inr(a.gross_amount - a.discounts_total - a.waivers_total)], ["Discounts and waivers", inr(a.discounts_total + a.waivers_total)], ["Paid", inr(a.paid_total)], ["Balance", inr(a.balance)]] as const).map(([k, v]) => (
          <div key={k}><dt className="text-xs text-ink-500">{k}</dt><dd className="font-semibold tabular-nums text-ink-900">{v}</dd></div>
        ))}
      </dl>
      {a.installments.length === 0 ? (
        <p className="text-sm text-ink-500">No installments are scheduled on this account.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-ink-500"><th className="py-1 pr-3">Installment</th><th className="pr-3">Due</th><th className="pr-3 text-right">Amount</th><th className="pr-3 text-right">Balance</th><th className="pr-3">Status</th><th /></tr></thead>
            <tbody>
              {a.installments.map((i) => (
                <tr key={i.id} className="border-t border-ink-900/5">
                  <td className="py-1.5 pr-3">{i.name}</td>
                  <td className={`pr-3 tabular-nums ${tone(i)}`}>{fmtDate(i.due_on)}</td>
                  <td className="pr-3 text-right tabular-nums">{inr(i.amount_due)}</td>
                  <td className={`pr-3 text-right font-medium tabular-nums ${tone(i)}`}>{inr(i.balance)}</td>
                  <td className="pr-3"><StatusBadge status={i.status} label={i.status} /></td>
                  <td className="py-1 text-right">
                    {i.balance > 0 && <PayButton amount={i.balance} busy={busyKey === `i${i.id}`} disabled={!canPay} onClick={() => onPay(a.id, i.id, `i${i.id}`)} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {open.length === 0 && <p className="mt-2 text-sm text-emerald-700">All installments are settled.</p>}
        </div>
      )}
      <h4 className="mb-2 mt-5 text-sm font-semibold text-ink-900">Payments and receipts</h4>
      {a.payments.length === 0 ? (
        <p className="text-sm text-ink-500">No payments have been recorded yet.</p>
      ) : (
        <ul className="divide-y divide-ink-900/5 text-sm">
          {a.payments.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                <b className="tabular-nums text-emerald-700">{inr(p.amount)}</b> · {fmtDate(p.paid_at)} · {label(p.method)}
                {p.receipt ? <span className="ml-2 font-mono text-xs text-ink-500">{p.receipt.receipt_number}</span> : null}
              </span>
              {p.receipt && <PdfButton path={`${base}/fees/receipts/${p.receipt.id}/pdf`} filename={`receipt-${p.receipt.receipt_number}.pdf`}>Official receipt</PdfButton>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
