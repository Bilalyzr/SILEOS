/** Payment Allocation Form (F2 Tab 1): pick one/many open or partially-paid
 * invoices, full or partial amounts per line, payment mode (cheque reveals
 * cheque meta), transaction ref, live net total in tabular-nums. */
import { useMemo, useState } from "react";
import { toast } from "react-hot-toast";
import { IndianRupee } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  financeService,
  type PaymentMode,
  type PaymentReceipt,
  type StudentInvoice,
  type StudentSearchRow,
} from "@/services/financeService";
import { PAYMENT_MODE_LABEL, formatInr, todayIso } from "../finance-helpers";
import { StatusBadge } from "@/components/shared/StatusBadge";

const MODES: PaymentMode[] = ["CASH", "UPI", "CARD", "BANK_TRANSFER", "CHEQUE_DD", "ONLINE_GATEWAY"];

export function PaymentAllocationForm({
  iid,
  student,
  invoices,
  onReceipt,
  onPaid,
}: {
  iid: number;
  student: StudentSearchRow;
  invoices: StudentInvoice[];
  onReceipt: (receipt: PaymentReceipt) => void;
  onPaid: () => void;
}) {
  const open = invoices.filter((i) => i.status !== "VOIDED" && i.status !== "PAID" && i.balance_due > 0);
  const [amounts, setAmounts] = useState<Record<number, string>>({});
  const [mode, setMode] = useState<PaymentMode>("CASH");
  const [ref, setRef] = useState("");
  const [chequeNo, setChequeNo] = useState("");
  const [bank, setBank] = useState("");
  const [chequeDate, setChequeDate] = useState(todayIso());
  const [pending, setPending] = useState(false);

  const allocations = useMemo(
    () =>
      open
        .map((i) => ({ invoice: i, amount: Number(amounts[i.id] ?? "") }))
        .filter((a) => a.amount > 0)
        .map((a) => ({ invoiceId: a.invoice.id, amount: Math.min(a.amount, a.invoice.balance_due) })),
    [open, amounts],
  );
  const net = allocations.reduce((sum, a) => sum + a.amount, 0);

  const setFull = (invoice: StudentInvoice) =>
    setAmounts((prev) => ({ ...prev, [invoice.id]: String(invoice.balance_due) }));

  const submit = async () => {
    if (allocations.length === 0) {
      toast.error("Allocate at least one invoice amount");
      return;
    }
    if (mode === "CHEQUE_DD" && !chequeNo.trim()) {
      toast.error("Cheque number is required for Cheque/DD payments");
      return;
    }
    setPending(true);
    try {
      const receipt = await financeService.recordPayment(iid, {
        student_member_id: student.member_id,
        invoice_allocations: allocations,
        payment_mode: mode,
        transaction_ref: ref || undefined,
        cheque_meta:
          mode === "CHEQUE_DD" ? { chequeNo, bankName: bank, chequeDate } : undefined,
      });
      toast.success(
        mode === "CHEQUE_DD" ? "Receipt recorded — pending cheque clearance" : "Payment posted",
      );
      setAmounts({});
      setRef("");
      setChequeNo("");
      setBank("");
      onReceipt(receipt);
      onPaid();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Could not post payment");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="rounded-xl bg-white p-4" style={{ border: "1px solid #e4e7ec" }}>
      <h3 className="text-sm font-semibold text-ink-strong">Allocate payment</h3>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider text-ink-400">
              <th className="py-2">Invoice</th>
              <th className="py-2">Due date</th>
              <th className="py-2 text-right">Balance</th>
              <th className="py-2">Status</th>
              <th className="py-2 text-right">Pay now</th>
              <th className="py-2" />
            </tr>
          </thead>
          <tbody>
            {open.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-4 text-center text-ink-500">No open invoices — all dues cleared.</td>
              </tr>
            ) : null}
            {open.map((i) => (
              <tr key={i.id} className="border-t" style={{ borderTopColor: "#f1f3f5" }}>
                <td className="py-2 font-medium text-ink-800">{i.invoice_number}</td>
                <td className="py-2 text-ink-600">{i.due_date}</td>
                <td className="py-2 text-right tabular-nums text-ink-800">{formatInr(i.balance_due)}</td>
                <td className="py-2"><StatusBadge status={i.status.toLowerCase()} label={undefined} /></td>
                <td className="py-2 text-right">
                  <Input
                    type="number"
                    min={0}
                    max={i.balance_due}
                    className="w-28 text-right tabular-nums"
                    aria-label={`Amount for ${i.invoice_number}`}
                    value={amounts[i.id] ?? ""}
                    onChange={(e) => setAmounts((prev) => ({ ...prev, [i.id]: e.target.value }))}
                  />
                </td>
                <td className="py-2 text-right">
                  <Button variant="outline" size="sm" onClick={() => setFull(i)}>Full</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block text-xs text-ink-600">
          <span className="mb-1 block">Payment mode</span>
          <select
            value={mode}
            aria-label="Payment mode"
            className="w-full rounded-lg px-3 py-2 text-sm"
            style={{ border: "1px solid #e4e7ec" }}
            onChange={(e) => setMode(e.target.value as PaymentMode)}
          >
            {MODES.map((m) => <option key={m} value={m}>{PAYMENT_MODE_LABEL[m]}</option>)}
          </select>
        </label>
        <label className="block text-xs text-ink-600">
          <span className="mb-1 block">Transaction / instrument ref</span>
          <Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="UPI-4419… / CH-777" />
        </label>
        {mode === "CHEQUE_DD" ? (
          <>
            <label className="block text-xs text-ink-600">
              <span className="mb-1 block">Cheque number</span>
              <Input value={chequeNo} onChange={(e) => setChequeNo(e.target.value)} placeholder="CH-777" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Bank</span>
                <Input value={bank} onChange={(e) => setBank(e.target.value)} placeholder="SBI" />
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Cheque date</span>
                <Input type="date" value={chequeDate} onChange={(e) => setChequeDate(e.target.value)} />
              </label>
            </div>
          </>
        ) : null}
      </div>

      <div className="mt-4 flex items-center justify-between">
        <p className="text-sm text-ink-700">
          Net amount: <strong className="text-base tabular-nums text-ink-strong">{formatInr(net)}</strong>
        </p>
        <Button size="sm" disabled={pending || allocations.length === 0} onClick={() => void submit()}>
          <IndianRupee size={14} /> {pending ? "Posting…" : mode === "CHEQUE_DD" ? "Record cheque" : "Post payment"}
        </Button>
      </div>
    </div>
  );
}
