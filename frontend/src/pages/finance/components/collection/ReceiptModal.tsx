/** Printable fee receipt (F2 Tab 1): sequential Receipt No, campus header,
 * student details, itemized fee heads, payment mode, balance remaining and a
 * cashier signature line. Print CSS pattern copied from BusPassModal. */
import { useRef } from "react";
import { ExportButtons } from "@/lib/documents/ExportButtons";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type PaymentReceipt, type StudentInvoice, type StudentSearchRow } from "@/services/financeService";
import { PAYMENT_MODE_LABEL, formatInr, receiptTone } from "../finance-helpers";
import { StatusBadge } from "@/components/shared/StatusBadge";

export function ReceiptModal({
  student,
  receipt,
  invoices,
  campusName,
  onClose,
}: {
  student: StudentSearchRow;
  receipt: PaymentReceipt;
  invoices: StudentInvoice[];
  campusName: string;
  onClose: () => void;
}) {
  const printed = useRef<HTMLDivElement>(null);
  if (!receipt) return null;
  // Remaining balance across the invoices this receipt touched.
  const remaining = receipt.invoice_allocations.reduce((sum, a) => {
    const inv = invoices.find((i) => i.id === a.invoiceId);
    return sum + (inv?.balance_due ?? 0);
  }, 0);
  const lines = receipt.invoice_allocations.map((a) => {
    const inv = invoices.find((i) => i.id === a.invoiceId);
    return inv
      ? inv.line_items.map((li) => ({ ...li, invoice: inv.invoice_number }))
      : [{ description: `Invoice #${a.invoiceId}`, amount: a.amount, invoice: String(a.invoiceId) }];
  }).flat();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 p-4 print:bg-white" role="dialog" aria-modal>
      <div ref={printed} className="w-full max-w-md rounded-2xl bg-white p-5" style={{ border: "1px solid #e4e7ec" }}>
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">{campusName} · Fee receipt</p>
            <h3 className="text-lg font-semibold text-ink-strong">{receipt.receipt_number}</h3>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-md p-1.5 text-ink-600 hover:bg-ink-900/5 print:hidden">
            <X size={16} />
          </button>
        </div>

        <div className="mt-3 space-y-1 text-sm">
          <Row label="Student" value={student.full_name} strong />
          <Row label="Admission No" value={student.admission_number || "—"} />
          <Row label="Date" value={receipt.collected_at ? new Date(receipt.collected_at).toLocaleDateString("en-IN") : "—"} />
          <Row label="Payment mode" value={PAYMENT_MODE_LABEL[receipt.payment_mode]} />
          {receipt.cheque ? <Row label="Cheque" value={`${receipt.cheque.cheque_no} · ${receipt.cheque.bank}`} /> : null}
          {receipt.transaction_ref ? <Row label="Reference" value={receipt.transaction_ref} /> : null}
        </div>

        <table className="mt-4 w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider text-ink-400">
              <th className="py-1">Fee head</th>
              <th className="py-1">Invoice</th>
              <th className="py-1 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((li, idx) => (
              <tr key={idx} className="border-t" style={{ borderTopColor: "#f1f3f5" }}>
                <td className="py-1.5 text-ink-800">{li.description}</td>
                <td className="py-1.5 text-ink-500">{li.invoice}</td>
                <td className="py-1.5 text-right tabular-nums text-ink-800">{formatInr(li.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t" style={{ borderTopColor: "#e4e7ec" }}>
              <td colSpan={2} className="pt-2 text-xs uppercase tracking-wider text-ink-400">Total received</td>
              <td className="pt-2 text-right text-base font-semibold tabular-nums text-ink-strong">{formatInr(receipt.total_amount)}</td>
            </tr>
            <tr>
              <td colSpan={2} className="text-xs uppercase tracking-wider text-ink-400">Balance remaining</td>
              <td className="text-right tabular-nums text-ink-800">{formatInr(remaining)}</td>
            </tr>
          </tfoot>
        </table>

        <div className="mt-3 flex items-center gap-2 print:hidden">
          <StatusBadge status={receiptTone(receipt.status).toLowerCase()} label={receipt.status.replace("_", " ")} />
        </div>

        <div className="mt-6 flex items-end justify-between">
          <div className="text-xs text-ink-500">
            Computer-generated receipt · Campus OS
          </div>
          <div className="w-40 border-t pt-1 text-center text-xs text-ink-500" style={{ borderTopColor: "#111827" }}>
            Cashier signature
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2 print:hidden">
          <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
          <ExportButtons contentRef={printed} label="Print receipt" docCode="FIN" documentTitle="Fee Receipt"
            sourceEntityType="receiptNumber" sourceEntityId={String(receipt.receipt_number)} />
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <p className="flex justify-between text-xs">
      <span className="text-ink-500">{label}</span>
      <span className={strong ? "font-semibold text-ink-strong" : "font-medium text-ink-800"}>{value}</span>
    </p>
  );
}
