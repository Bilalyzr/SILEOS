/** The three tab bodies of the student fees page. */
import { GraduationCap, ShieldAlert, ShieldCheck, Undo2 } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import {
  fmtDate, inr, isOverdue, label,
  type FeeConcession, type FeeInvoice, type FeeReceipt, type FeeRefund, type MyFinance,
} from "./fees-helpers";

const badge = (status: string) => <StatusBadge status={status} label={label(status)} />;

const invoiceColumns: DataTableColumn<FeeInvoice>[] = [
  { key: "invoice_number", header: "Invoice #", className: "w-40 font-mono" },
  { key: "term_label", header: "Term", className: "w-32" },
  { key: "source_module", header: "Type", className: "w-28", render: (r) => label(r.source_module) },
  {
    key: "due_date", header: "Due date", className: "w-36 tabular-nums",
    render: (r) => <span className={isOverdue(r) ? "font-medium text-rose-600" : "text-ink-900"}>{fmtDate(r.due_date)}</span>,
  },
  { key: "net_payable", header: "Net payable", className: "w-32 text-right tabular-nums", render: (r) => inr(r.net_payable) },
  { key: "paid_amount", header: "Paid", className: "w-28 text-right tabular-nums", render: (r) => inr(r.paid_amount) },
  {
    key: "balance_due", header: "Balance due", className: "w-32 text-right tabular-nums",
    render: (r) => <span className={isOverdue(r) ? "font-bold text-rose-600" : "text-ink-900"}>{inr(r.balance_due)}</span>,
  },
  { key: "status", header: "Status", className: "w-32", render: (r) => badge(r.status) },
];

const receiptColumns: DataTableColumn<FeeReceipt>[] = [
  { key: "receipt_number", header: "Receipt #", className: "w-40 font-mono" },
  { key: "collected_at", header: "Date", className: "w-36 tabular-nums", render: (r) => fmtDate(r.collected_at) },
  { key: "payment_mode", header: "Mode", className: "w-32", render: (r) => label(r.payment_mode) },
  { key: "total_amount", header: "Amount", className: "w-28 text-right tabular-nums", render: (r) => <span className="text-emerald-600">{inr(r.total_amount)}</span> },
  { key: "status", header: "Status", className: "w-32", render: (r) => badge(r.status) },
];

const concessionColumns: DataTableColumn<FeeConcession>[] = [
  { key: "request_type", header: "Type", render: (r) => label(r.request_type) },
  { key: "amount", header: "Amount", className: "w-28 text-right tabular-nums", render: (r) => inr(r.amount) },
  { key: "reason", header: "Reason", className: "min-w-[200px]" },
  { key: "status", header: "Status", render: (r) => badge(r.status) },
  { key: "created_at", header: "Requested", className: "w-36 tabular-nums", render: (r) => fmtDate(r.created_at) },
];

const refundColumns: DataTableColumn<FeeRefund>[] = [
  { key: "refund_type", header: "Type", render: (r) => label(r.refund_type) },
  { key: "amount", header: "Amount", className: "w-28 text-right tabular-nums", render: (r) => inr(r.amount) },
  { key: "payout_mode", header: "Payout mode", className: "w-32", render: (r) => label(r.payout_mode) },
  { key: "status", header: "Status", render: (r) => badge(r.status) },
  { key: "created_at", header: "Requested", className: "w-36 tabular-nums", render: (r) => fmtDate(r.created_at) },
];

export function OpenInvoicesTab({ data }: { data: MyFinance }) {
  const open = data.invoices.filter((i) => i.status !== "PAID" && i.status !== "VOIDED");
  return (
    <div className="space-y-4">
      {open.length === 0 ? (
        <div className="py-12 text-center text-ink-500">
          <ShieldCheck size={48} className="mx-auto mb-3 text-emerald-400" />
          <p className="font-medium">No open invoices</p>
          <p className="text-sm">You have no outstanding balances.</p>
        </div>
      ) : (
        <DataTable<FeeInvoice> rows={open} rowKey={(r) => r.id} columns={invoiceColumns} emptyTitle="No open invoices" />
      )}
      <p className="text-xs text-ink-500">These invoices come from the finance ledger and are settled at the finance desk.</p>
    </div>
  );
}

export function ReceiptsTab({ data }: { data: MyFinance }) {
  return (
    <DataTable<FeeReceipt>
      rows={data.receipts}
      rowKey={(r) => r.id}
      columns={receiptColumns}
      emptyTitle="No payment receipts"
      emptyDescription="Receipts will appear here after a payment is recorded."
    />
  );
}

function Stat({ title, value, tone }: { title: string; value: string; tone: string }) {
  return (
    <div className="rounded-lg border border-ink-900/10 bg-white p-4">
      <p className="text-xs text-ink-500">{title}</p>
      <p className={`text-2xl font-bold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}

export function ScholarshipsTab({ data }: { data: MyFinance }) {
  const c = data.clearance;
  return (
    <div className="space-y-6">
      <section>
        <h3 className="mb-3 flex items-center gap-2 font-semibold text-ink-900"><GraduationCap size={18} className="text-blue-600" /> Scholarships and concessions</h3>
        <DataTable<FeeConcession> rows={data.concessions} rowKey={(r) => r.id} columns={concessionColumns} emptyTitle="No concessions" emptyDescription="No scholarships or concessions on record." />
      </section>
      <section>
        <h3 className="mb-3 flex items-center gap-2 font-semibold text-ink-900"><Undo2 size={18} className="text-emerald-600" /> Refunds and security deposit</h3>
        <DataTable<FeeRefund> rows={data.refunds} rowKey={(r) => r.id} columns={refundColumns} emptyTitle="No refunds" emptyDescription="No refund requests on record." />
      </section>
      <section>
        <h3 className="mb-3 flex items-center gap-2 font-semibold text-ink-900"><ShieldAlert size={18} className="text-amber-600" /> Finance clearance</h3>
        {c ? (
          <div className="grid gap-4 sm:grid-cols-4">
            <Stat title="Total dues" value={inr(c.total_due)} tone={c.total_due > 0 ? "text-rose-600" : "text-emerald-600"} />
            <Stat title="Hostel dues" value={c.hostel_cleared ? "Cleared" : inr(c.hostel_due)} tone={c.hostel_cleared ? "text-emerald-600" : "text-rose-600"} />
            <Stat title="Transport dues" value={c.transport_due > 0 ? inr(c.transport_due) : "Cleared"} tone={c.transport_due > 0 ? "text-rose-600" : "text-emerald-600"} />
            <Stat title="Exam fee" value={c.exam_fee_cleared ? "Cleared" : "Pending"} tone={c.exam_fee_cleared ? "text-emerald-600" : "text-rose-600"} />
          </div>
        ) : (
          <p className="text-sm text-ink-500">No clearance information is available yet.</p>
        )}
      </section>
    </div>
  );
}
