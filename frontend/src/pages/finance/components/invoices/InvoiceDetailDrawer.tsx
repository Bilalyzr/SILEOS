/** Invoice DetailDrawer (Tab 1): itemized line items, applied concessions,
 * late fees, linked receipts, ledger mini-timeline, and actions. */
import { ExportButtons } from "@/lib/documents/ExportButtons";
import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "react-hot-toast";
import { AlertTriangle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { financeService, type InvoiceDetail } from "@/services/financeService";
import { formatInr, SOURCE_MODULE_LABEL, CONCESSION_TYPE_LABEL, invoiceTone, receiptTone } from "../finance-helpers";
import { StatusBadge } from "@/components/shared/StatusBadge";

export function InvoiceDetailDrawer({
  iid,
  invoice,
  onClose,
}: {
  iid: number;
  invoice: InvoiceDetail;
  onClose: () => void;
}) {
  const [action, setAction] = useState<"void" | "late_fee" | "waiver" | null>(null);
  const [pending, setPending] = useState(false);

  const lateFee = useQuery({
    queryKey: ["finance-late-fee-structure", iid, invoice.academic_year],
    queryFn: async () => {
      const structures = await financeService.structures(iid);
      return structures.find((s) => s.academic_year === invoice.academic_year);
    },
    enabled: !!invoice.academic_year,
  });

  const printed = useRef<HTMLDivElement>(null);
  const runAction = async () => {
    if (!action) return;
    if (action === "void" && invoice.status !== "DRAFT" && invoice.balance_due > 0) {
      toast.error("Only DRAFT or unpaid invoices can be voided");
      return;
    }
    setPending(true);
    try {
      if (action === "void") {
        await financeService.voidInvoice(iid, invoice.id);
        toast.success("Invoice voided");
      } else if (action === "late_fee") {
        const structure = lateFee.data;
        if (!structure || structure.late_fee_amount <= 0) {
          toast.error("No late fee configured for this structure");
          return;
        }
        // The backend sweep handles late fees; here we just trigger it for this invoice
        await financeService.sweepOverdue(iid);
        toast.success("Late fee sweep triggered");
      } else if (action === "waiver") {
        // Create a concession request of type LATE_FEE_WAIVER
        await financeService.createConcession(iid, {
          student_member_id: invoice.student_member_id,
          invoice_id: invoice.id,
          request_type: "LATE_FEE_WAIVER",
          amount: invoice.late_fee_amount,
          reason: "Manual late-fee waiver",
        });
        toast.success("Late-fee waiver requested");
      }
      setAction(null);
      onClose();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Action failed");
    } finally {
      setPending(false);
    }
  };

  return (
    <DetailDrawer
      open={true}
      title={`Invoice ${invoice.invoice_number}`}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <PermissionGate permission="finance.fees.collect">
            <ExportButtons contentRef={printed} label="Print" docCode="FIN" documentTitle={`Invoice ${invoice.invoice_number}`}
              sourceEntityType="invoiceId" sourceEntityId={String(invoice.id)} />
          </PermissionGate>
          <PermissionGate permission="finance.fees.verify">
            <Button variant="outline" size="sm" onClick={() => setAction("late_fee")}>
              <AlertTriangle size={14} /> Apply Late Fee
            </Button>
            <Button variant="outline" size="sm" onClick={() => setAction("waiver")}>
              <AlertTriangle size={14} /> Late-fee Waiver
            </Button>
          </PermissionGate>
          <PermissionGate permission="finance.fees.verify">
            <Button variant="outline" size="sm" className="text-rose-600" onClick={() => setAction("void")}>
              <Trash2 size={14} /> Void
            </Button>
          </PermissionGate>
        </div>
      }
    >
      <div ref={printed} className="space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded bg-limestone-100 text-ink-700">
              {SOURCE_MODULE_LABEL[invoice.source_module] ?? invoice.source_module}
            </span>
            <StatusBadge status={invoiceTone(invoice.status).toLowerCase()} label={invoice.status.replace("_", " ")} />
          </div>
          <div className="text-right text-sm">
            <p className="text-ink-500">Due</p>
            <p className="text-lg font-semibold tabular-nums text-ink-900">{invoice.due_date}</p>
          </div>
        </div>

        {/* Amounts */}
        <div className="grid grid-cols-2 gap-4 rounded-xl bg-white p-4" style={{ border: "1px solid #e4e7ec" }}>
          <AmountCard label="Gross" value={invoice.gross_amount} />
          <AmountCard label="Concessions" value={invoice.concession_amount} tone="approved" />
          <AmountCard label="Late Fees" value={invoice.late_fee_amount} tone="rejected" />
          <AmountCard label="Net Payable" value={invoice.net_payable} strong />
          <AmountCard label="Paid" value={invoice.paid_amount} tone="approved" />
          <AmountCard label="Balance Due" value={invoice.balance_due} tone={invoice.balance_due > 0 ? "rejected" : "approved"} strong />
        </div>

        {/* Line Items */}
        <section>
          <h4 className="text-sm font-semibold text-ink-900 mb-2">Line Items</h4>
          <div className="rounded-xl overflow-hidden" style={{ border: "1px solid #e4e7ec" }}>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-ink-400 bg-limestone-50">
                  <th className="py-2 px-3">Fee Head</th>
                  <th className="py-2 px-3">Description</th>
                  <th className="py-2 px-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {invoice.line_items.map((li, idx) => (
                  <tr key={idx} className="border-t" style={{ borderTopColor: "#f1f3f5" }}>
                    <td className="py-2 px-3 text-ink-600">{li.feeHeadId ? `Head #${li.feeHeadId}` : "Custom"}</td>
                    <td className="py-2 px-3 text-ink-800">{li.description}</td>
                    <td className="py-2 px-3 text-right tabular-nums text-ink-800">{formatInr(li.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-limestone-50">
                  <td colSpan={2} className="py-2 px-3 text-xs uppercase tracking-wider text-ink-500">Total</td>
                  <td className="py-2 px-3 text-right text-base font-semibold tabular-nums text-ink-900">{formatInr(invoice.gross_amount)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        {/* Concessions */}
        {invoice.concessions.length > 0 ? (
          <section>
            <h4 className="text-sm font-semibold text-ink-900 mb-2">Applied Concessions</h4>
            <ul className="space-y-2">
              {invoice.concessions.map((c) => (
                <li key={c.id} className="rounded-lg bg-white p-3 text-sm" style={{ border: "1px solid #e4e7ec" }}>
                  <div className="flex justify-between">
                    <span className="font-medium text-ink-800">{CONCESSION_TYPE_LABEL[c.request_type] ?? c.request_type}</span>
                    <span className="tabular-nums text-ink-900">{formatInr(c.amount)}</span>
                  </div>
                  <p className="text-xs text-ink-500">{c.reason}</p>
                  <StatusBadge status={c.status.toLowerCase()} label={c.status} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* Receipts */}
        {invoice.receipts.length > 0 ? (
          <section>
            <h4 className="text-sm font-semibold text-ink-900 mb-2">Linked Receipts</h4>
            <ul className="space-y-2">
              {invoice.receipts.map((r) => (
                <li key={r.id} className="rounded-lg bg-white p-3 text-sm" style={{ border: "1px solid #e4e7ec" }}>
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-medium text-ink-800">{r.receipt_number}</span>
                    <StatusBadge status={receiptTone(r.status).toLowerCase()} label={r.status.replace("_", " ")} />
                    <span className="tabular-nums text-ink-900">{formatInr(r.total_amount)}</span>
                  </div>
                  <p className="text-xs text-ink-500">{r.payment_mode} · {r.transaction_ref || "—"}</p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* Ledger Timeline */}
        {invoice.ledger.length > 0 ? (
          <section>
            <h4 className="text-sm font-semibold text-ink-900 mb-2">Ledger Timeline</h4>
            <ul className="space-y-2 max-h-64 overflow-auto">
              {invoice.ledger.map((e) => (
                <li key={e.id} className="rounded-lg bg-white p-3 text-sm" style={{ border: "1px solid #e4e7ec" }}>
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-xs">
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${e.entry_type === "CREDIT" ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>
                        {e.entry_type}
                      </span>
                      <span className="text-ink-600">{e.category}</span>
                    </span>
                    <span className={`tabular-nums font-medium ${e.entry_type === "CREDIT" ? "text-emerald-700" : "text-rose-700"}`}>
                      {e.entry_type === "CREDIT" ? "−" : "+"} {formatInr(e.amount)}
                    </span>
                  </div>
                  <p className="text-xs text-ink-500">{e.reference_no} · {e.created_at ? new Date(e.created_at).toLocaleString("en-IN") : "—"}</p>
                  {e.remarks ? <p className="text-xs text-ink-400">{e.remarks}</p> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      <ConfirmModal
        open={action !== null}
        title={action === "void" ? "Void this invoice?" : action === "late_fee" ? "Trigger late-fee sweep?" : "Request late-fee waiver?"}
        message={
          action === "void"
            ? `Invoice ${invoice.invoice_number} will be voided. An immutable REVERSAL entry will restore the balance.`
            : action === "late_fee"
              ? `This will run the overdue sweep for the campus. Late fees respect grace days and caps.`
              : `A LATE_FEE_WAIVER concession request will be created for Rs. ${formatInr(invoice.late_fee_amount)}.`
        }
        confirmLabel={action === "void" ? "Void Invoice" : action === "late_fee" ? "Run Sweep" : "Request Waiver"}
        danger={action === "void"}
        pending={pending}
        onConfirm={() => void runAction()}
        onCancel={() => setAction(null)}
      />
    </DetailDrawer>
  );
}

function AmountCard({ label, value, tone, strong }: { label: string; value: number; tone?: "approved" | "rejected"; strong?: boolean }) {
  return (
    <div className="text-center">
      <p className="text-xs uppercase tracking-wider text-ink-500">{label}</p>
      <p className={`mt-1 tabular-nums font-semibold ${strong ? "text-xl" : "text-lg"} ${tone === "approved" ? "text-emerald-700" : tone === "rejected" ? "text-rose-700" : "text-ink-900"}`}>
        {formatInr(value)}
      </p>
    </div>
  );
}
