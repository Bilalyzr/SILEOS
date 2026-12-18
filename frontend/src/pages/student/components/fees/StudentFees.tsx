/**
 * Student Fees — /student/fees
 * Connected to Finance Ledger backend
 * 3 tabs: Open Invoices & Installments, Payment Receipts, Scholarships & Refunds
 */
import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { WorkspaceFrame } from "@/pages/campus/workspace-helpers";
import { useWorkspace } from "@/pages/campus/workspace-helpers";
import { usePermission } from "@/auth/rbac/usePermission";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar, FileText, CreditCard, Download, AlertCircle, CheckCircle, Clock, DollarSign, Receipt, GraduationCap, Refund, ShieldCheck, ShieldAlert } from "lucide-react";
import { api } from "@/api/axios";
import { format, parseISO, isPast, differenceInDays } from "date-fns";

const ROOT = (iid: number) => `/institutions/${iid}/student`;

interface StudentInvoice {
  id: number;
  invoice_number: string;
  student_member_id: number;
  academic_year: string;
  term_label: string;
  line_items: Array<{ feeHeadId: number; description: string; amount: string }>;
  gross_amount: number;
  concession_amount: number;
  late_fee_amount: number;
  net_payable: number;
  paid_amount: number;
  balance_due: number;
  due_date: string;
  status: "DRAFT" | "ISSUED" | "PARTIALLY_PAID" | "PAID" | "OVERDUE" | "VOIDED";
  source_module: string;
  created_at: string;
}

interface PaymentReceipt {
  id: number;
  receipt_number: string;
  student_member_id: number;
  invoice_allocations: Array<{ invoiceId: number; amount: number }>;
  total_amount: number;
  payment_mode: "CASH" | "UPI" | "CARD" | "BANK_TRANSFER" | "CHEQUE_DD" | "ONLINE_GATEWAY";
  transaction_ref: string;
  cheque?: { cheque_no: string; bank: string; date: string } | null;
  status: "POSTED" | "PENDING_CLEARANCE" | "REVERSED";
  collected_at?: string;
}

interface ConcessionRequest {
  id: number;
  invoice_id?: number;
  request_type: string;
  amount: number;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  created_at: string;
}

interface RefundRequest {
  id: number;
  refund_type: string;
  amount: number;
  payout_mode: string;
  status: "PENDING" | "APPROVED" | "PAID" | "REJECTED";
  created_at: string;
}

interface Clearance {
  total_due: number;
  hostel_due: number;
  transport_due: number;
  exam_fee_cleared: boolean;
  hostel_cleared: boolean;
}

interface MyFinanceData {
  invoices: StudentInvoice[];
  receipts: PaymentReceipt[];
  clearance: Clearance;
  concessions: ConcessionRequest[];
  refunds: RefundRequest[];
}

function StatusBadgeWrapper({ status }: { status: string }) {
  const colors: Record<string, "emerald" | "amber" | "rose" | "slate" | "blue" | "purple"> = {
    PAID: "emerald",
    ISSUED: "blue",
    PARTIALLY_PAID: "amber",
    OVERDUE: "rose",
    VOIDED: "slate",
    DRAFT: "slate",
    POSTED: "emerald",
    PENDING_CLEARANCE: "amber",
    REVERSED: "rose",
    PENDING: "amber",
    APPROVED: "emerald",
    REJECTED: "rose",
  };
  return <StatusBadge status={status} customColor={colors[status] || "slate"} />;
}

function FeeHeadBadge({ module }: { module: string }) {
  const colors: Record<string, "blue" | "amber" | "purple" | "emerald" | "rose"> = {
    ACADEMICS: "blue",
    HOSTEL: "amber",
    TRANSPORT: "purple",
    EXAM: "emerald",
    MANUAL: "rose",
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${colors[module] ? `bg-${colors[module]}-100 text-${colors[module]}-800` : "bg-ink-100 text-ink-700"}`}>
      {module}
    </span>
  );
}

function OpenInvoicesTab({ data, onPay }: { data: MyFinanceData | undefined; onPay: (invoice: StudentInvoice) => void }) {
  const invoices = data?.invoices?.filter((i) => i.status !== "PAID" && i.status !== "VOIDED") ?? [];

  return (
    <div className="space-y-4">
      <DataTable<StudentInvoice>
        rows={invoices}
        rowKey={(r) => r.id}
        loading={!data}
        emptyTitle="No open invoices"
        emptyDescription="All caught up! No pending invoices."
        columns={[
          {
            key: "invoice_number", header: "Invoice #", className: "w-40 font-mono",
            render: (r) => <span className="font-medium text-ink-900">{r.invoice_number}</span>,
          },
          {
            key: "term_label", header: "Term", className: "w-32",
          },
          {
            key: "source_module", header: "Type", className: "w-28",
            render: (r) => <FeeHeadBadge module={r.source_module} />,
          },
          {
            key: "due_date", header: "Due Date", className: "w-36 tabular-nums",
            render: (r) => {
              const overdue = isPast(parseISO(r.due_date)) && r.status !== "PAID";
              return (
                <span className={overdue ? "text-rose-600 font-medium" : "text-ink-900"}>
                  {format(parseISO(r.due_date), "PP")}
                  {overdue && <AlertCircle size={12} className="ml-1 inline text-rose-500" />}
                </span>
              );
            },
          },
          {
            key: "net_payable", header: "Net Payable", className: "w-32 tabular-nums text-right font-medium",
            render: (r) => <span className="text-ink-900">₹{r.net_payable.toLocaleString()}</span>,
          },
          {
            key: "balance_due", header: "Balance Due", className: "w-32 tabular-nums text-right",
            render: (r) => {
              const overdue = r.balance_due > 0 && isPast(parseISO(r.due_date));
              return (
                <span className={overdue ? "text-rose-600 font-bold" : "text-ink-900"}>
                  ₹{r.balance_due.toLocaleString()}
                </span>
              );
            },
          },
          {
            key: "status", header: "Status", className: "w-32",
            render: (r) => <StatusBadgeWrapper status={r.status} />,
          },
          {
            key: "actions", header: "", className: "w-28",
            render: (r) => r.balance_due > 0 && (
              <Button size="sm" variant="outline" onClick={() => onPay(r)} className="w-full justify-center">
                <CreditCard size={14} className="mr-1" /> Pay Now
              </Button>
            ),
          },
        ] as DataTableColumn<StudentInvoice>[]}
      />
      {(!data || invoices.length === 0) && (
        <div className="text-center py-12 text-ink-500">
          <ShieldCheck size={48} className="mx-auto mb-3 text-emerald-400" />
          <p className="font-medium">All invoices paid!</p>
          <p className="text-sm">No outstanding balances.</p>
        </div>
      )}
    </div>
  );
}

function ReceiptsTab({ data }: { data: MyFinanceData | undefined }) {
  return (
    <div className="space-y-4">
      <DataTable<PaymentReceipt>
        rows={data?.receipts ?? []}
        rowKey={(r) => r.id}
        loading={!data}
        emptyTitle="No payment receipts"
        emptyDescription="Receipts will appear here after you make a payment."
        columns={[
          {
            key: "receipt_number", header: "Receipt #", className: "w-40 font-mono",
            render: (r) => <span className="font-medium text-ink-900">{r.receipt_number}</span>,
          },
          {
            key: "collected_at", header: "Date", className: "w-36 tabular-nums",
            render: (r) => format(parseISO(r.collected_at || ""), "PP"),
          },
          {
            key: "payment_mode", header: "Mode", className: "w-28",
            render: (r) => <StatusBadgeWrapper status={r.payment_mode} />,
          },
          {
            key: "total_amount", header: "Amount", className: "w-28 tabular-nums text-right font-medium",
            render: (r) => <span className="text-emerald-600">₹{r.total_amount.toLocaleString()}</span>,
          },
          {
            key: "status", header: "Status", className: "w-32",
            render: (r) => <StatusBadgeWrapper status={r.status} />,
          },
          {
            key: "actions", header: "", className: "w-28",
            render: (r) => (
              <Button size="sm" variant="ghost" onClick={() => window.open(`/api/institutions/${r.id}/receipts/${r.id}/pdf`, "_blank")} className="p-1">
                <Download size={14} />
              </Button>
            ),
          },
        ] as DataTableColumn<PaymentReceipt>[]}
      />
    </div>
  );
}

function ScholarshipsTab({ data }: { data: MyFinanceData | undefined }) {
  return (
    <div className="space-y-6">
      <section>
        <h3 className="font-semibold text-ink-900 mb-3 flex items-center gap-2">
          <GraduationCap size={18} className="text-blue-600" /> Active Scholarships / Concessions
        </h3>
        <DataTable<ConcessionRequest>
          rows={data?.concessions ?? []}
          rowKey={(r) => r.id}
          loading={!data}
          emptyTitle="No concessions"
          emptyDescription="No active scholarships or concessions."
          columns={[
            { key: "id", header: "ID", className: "w-20 tabular-nums" },
            { key: "request_type", header: "Type", render: (r) => <StatusBadgeWrapper status={r.request_type} /> },
            { key: "amount", header: "Amount", className: "w-28 tabular-nums text-right", render: (r) => `₹${r.amount.toLocaleString()}` },
            { key: "reason", header: "Reason", className: "min-w-[200px]" },
            { key: "status", header: "Status", render: (r) => <StatusBadgeWrapper status={r.status} /> },
            { key: "created_at", header: "Requested", className: "w-36 tabular-nums", render: (r) => format(parseISO(r.created_at), "PP") },
          ] as DataTableColumn<ConcessionRequest>[]}
        />
      </section>

      <section>
        <h3 className="font-semibold text-ink-900 mb-3 flex items-center gap-2">
          <Refund size={18} className="text-emerald-600" /> Refunds & Security Deposit
        </h3>
        <DataTable<RefundRequest>
          rows={data?.refunds ?? []}
          rowKey={(r) => r.id}
          loading={!data}
          emptyTitle="No refunds"
          emptyDescription="No refund requests or security deposit refunds."
          columns={[
            { key: "id", header: "ID", className: "w-20 tabular-nums" },
            { key: "refund_type", header: "Type", render: (r) => <StatusBadgeWrapper status={r.refund_type} /> },
            { key: "amount", header: "Amount", className: "w-28 tabular-nums text-right", render: (r) => `₹${r.amount.toLocaleString()}` },
            { key: "payout_mode", header: "Payout Mode", className: "w-28" },
            { key: "status", header: "Status", render: (r) => <StatusBadgeWrapper status={r.status} /> },
            { key: "created_at", header: "Requested", className: "w-36 tabular-nums", render: (r) => format(parseISO(r.created_at), "PP") },
          ] as DataTableColumn<RefundRequest>[]}
        />
      </section>

      <section>
        <h3 className="font-semibold text-ink-900 mb-3 flex items-center gap-2">
          <ShieldAlert size={18} className="text-amber-600" /> Finance Clearance Status
        </h3>
        <div className="grid gap-4 sm:grid-cols-4">
          <div className="rounded-lg border border-ink-900/10 bg-white p-4">
            <p className="text-xs text-ink-500">Total Dues</p>
            <p className="text-2xl font-bold tabular-nums text-ink-900">₹{data?.clearance?.total_due?.toLocaleString() || "0"}</p>
          </div>
          <div className="rounded-lg border border-ink-900/10 bg-white p-4">
            <p className="text-xs text-ink-500">Hostel Dues</p>
            <p className={`text-2xl font-bold tabular-nums ${data?.clearance?.hostel_cleared ? "text-emerald-600" : "text-rose-600"}`}>
              {data?.clearance?.hostel_cleared ? "Cleared" : `₹${data?.clearance?.hostel_due?.toLocaleString() || "0"}`}
            </p>
          </div>
          <div className="rounded-lg border border-ink-900/10 bg-white p-4">
            <p className="text-xs text-ink-500">Transport Dues</p>
            <p className={`text-2xl font-bold tabular-nums ${data?.clearance?.transport_due === 0 ? "text-emerald-600" : "text-rose-600"}`}>
              {data?.clearance?.transport_due === 0 ? "Cleared" : `₹${data?.clearance?.transport_due?.toLocaleString() || "0"}`}
            </p>
          </div>
          <div className="rounded-lg border border-ink-900/10 bg-white p-4">
            <p className="text-xs text-ink-500">Exam Fee</p>
            <StatusBadgeWrapper status={data?.clearance?.exam_fee_cleared ? "PAID" : "OVERDUE"} />
          </div>
        </div>
      </section>
    </div>
  );
}

export function StudentFees() {
  const { ws, loading } = useWorkspace();
  const { role } = usePermission();
  const institutionId = ws?.institutionId;
  const queryClient = useQueryClient();
  const [openPayModal, setOpenPayModal] = React.useState<StudentInvoice | null>(null);
  const [payForm, setPayForm] = React.useState({ payment_mode: "CASH", transaction_ref: "", cheque_no: "", cheque_bank: "", cheque_date: "" });

  const { data } = useQuery({
    queryKey: ["student-fees", institutionId],
    queryFn: () => api.get<MyFinanceData>(`${ROOT(institutionId)}/finance/my`).then((r) => r.data),
    enabled: !!institutionId,
  });

  const payMutation = useMutation({
    mutationFn: (data: { student_member_id: number; invoice_allocations: Array<{ invoiceId: number; amount: number }>; payment_mode: string; transaction_ref: string; cheque_no?: string; cheque_bank?: string; cheque_date?: string }) =>
      api.post(`${ROOT(institutionId)}/finance/payments`, data),
    onSuccess: () => {
      setOpenPayModal(null);
      setPayForm({ payment_mode: "CASH", transaction_ref: "", cheque_no: "", cheque_bank: "", cheque_date: "" });
      queryClient.invalidateQueries({ queryKey: ["student-fees", institutionId] });
    },
  });

  const handlePay = (invoice: StudentInvoice) => {
    setOpenPayModal(invoice);
    setPayForm({ payment_mode: "CASH", transaction_ref: "", cheque_no: "", cheque_bank: "", cheque_date: "" });
  };

  const handlePaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!openPayModal) return;
    payMutation.mutate({
      student_member_id: openPayModal.student_member_id,
      invoice_allocations: [{ invoiceId: openPayModal.id, amount: openPayModal.balance_due }],
      payment_mode: payForm.payment_mode,
      transaction_ref: payForm.transaction_ref,
      cheque_no: payForm.cheque_no,
      cheque_bank: payForm.cheque_bank,
      cheque_date: payForm.cheque_date,
    });
  };

  const openInvoices = data?.invoices?.filter((i) => i.status !== "PAID" && i.status !== "VOIDED") ?? [];
  const totalBilled = data?.invoices?.reduce((a, i) => a + i.net_payable, 0) || 0;
  const totalPaid = data?.invoices?.reduce((a, i) => a + i.paid_amount, 0) || 0;
  const balanceDue = data?.invoices?.reduce((a, i) => a + i.balance_due, 0) || 0;
  const activeConcession = data?.concessions?.find((c) => c.status === "APPROVED");

  if (loading || !institutionId) return <WorkspaceFrame role={role} ws={ws} loading={loading} title="My Fees" subtitle="Loading..." />;

  return (
    <WorkspaceFrame
      role={role}
      ws={ws}
      loading={loading}
      title="My Fees"
      subtitle="Invoices, payments, scholarships and finance clearance."
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-6">
        <div className="rounded-lg border border-ink-900/10 bg-white p-4">
          <p className="text-xs text-ink-500">Total Billed</p>
          <p className="text-2xl font-bold tabular-nums text-ink-900">₹{totalBilled.toLocaleString()}</p>
        </div>
        <div className="rounded-lg border border-ink-900/10 bg-white p-4">
          <p className="text-xs text-ink-500">Total Paid</p>
          <p className="text-2xl font-bold tabular-nums text-emerald-600">₹{totalPaid.toLocaleString()}</p>
        </div>
        <div className="rounded-lg border border-ink-900/10 bg-white p-4">
          <p className="text-xs text-ink-500">Balance Due</p>
          <p className="text-2xl font-bold tabular-nums text-rose-600">₹{balanceDue.toLocaleString()}</p>
        </div>
        <div className="rounded-lg border border-ink-900/10 bg-white p-4">
          <p className="text-xs text-ink-500">Active Concession</p>
          <p className="text-xl font-bold text-blue-600">{activeConcession ? `₹${activeConcession.amount.toLocaleString()}` : "—"}</p>
        </div>
      </div>

      <Tabs defaultValue="invoices" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="invoices"><FileText size={16} className="mr-2" /> Open Invoices & Installments</TabsTrigger>
          <TabsTrigger value="receipts"><Receipt size={16} className="mr-2" /> Payment Receipts</TabsTrigger>
          <TabsTrigger value="scholarships"><GraduationCap size={16} className="mr-2" /> Scholarships & Refunds</TabsTrigger>
        </TabsList>
        <TabsContent value="invoices" className="mt-4">
          <OpenInvoicesTab data={data} onPay={handlePay} />
        </TabsContent>
        <TabsContent value="receipts" className="mt-4">
          <ReceiptsTab data={data} />
        </TabsContent>
        <TabsContent value="scholarships" className="mt-4">
          <ScholarshipsTab data={data} />
        </TabsContent>
      </Tabs>

      {/* Pay Now Modal */}
      <DetailDrawer open={!!openPayModal} title="Pay Now" onClose={() => setOpenPayModal(null)}>
        {openPayModal && (
          <form onSubmit={handlePaySubmit} className="space-y-4">
            <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-3">
              <p className="text-xs text-ink-500">Invoice</p>
              <p className="font-bold text-ink-900">{openPayModal.invoice_number}</p>
              <p className="text-sm text-ink-600">{openPayModal.term_label} • ₹{openPayModal.balance_due.toLocaleString()} due by {format(parseISO(openPayModal.due_date), "PP")}</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-700 mb-1">Payment Mode</label>
              <Select value={payForm.payment_mode} onValueChange={(v: string) => setPayForm({ ...payForm, payment_mode: v })} className="w-full">
                <SelectTrigger><SelectValue placeholder="Select mode" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="CASH">Cash</SelectItem>
                  <SelectItem value="UPI">UPI</SelectItem>
                  <SelectItem value="CARD">Card</SelectItem>
                  <SelectItem value="BANK_TRANSFER">Bank Transfer</SelectItem>
                  <SelectItem value="CHEQUE_DD">Cheque / DD</SelectItem>
                  <SelectItem value="ONLINE_GATEWAY">Online Gateway</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-700 mb-1">Transaction Reference (optional)</label>
              <Input value={payForm.transaction_ref} onChange={(e) => setPayForm({ ...payForm, transaction_ref: e.target.value })} placeholder="UTR / Ref #" />
            </div>
            {payForm.payment_mode === "CHEQUE_DD" && (
              <div className="grid gap-4 sm:grid-cols-3 border-t border-ink-900/10 pt-4">
                <div>
                  <label className="block text-sm font-medium text-ink-700 mb-1">Cheque No.</label>
                  <Input value={payForm.cheque_no} onChange={(e) => setPayForm({ ...payForm, cheque_no: e.target.value })} required />
                </div>
                <div>
                  <label className="block text-sm font-medium text-ink-700 mb-1">Bank Name</label>
                  <Input value={payForm.cheque_bank} onChange={(e) => setPayForm({ ...payForm, cheque_bank: e.target.value })} required />
                </div>
                <div>
                  <label className="block text-sm font-medium text-ink-700 mb-1">Cheque Date</label>
                  <Input type="date" value={payForm.cheque_date} onChange={(e) => setPayForm({ ...payForm, cheque_date: e.target.value })} required />
                </div>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpenPayModal(null)}>Cancel</Button>
              <Button type="submit" disabled={payMutation.isPending}>{payMutation.isPending ? "Processing..." : "Pay Now"}</Button>
            </div>
          </form>
        )}
      </DetailDrawer>
    </WorkspaceFrame>
  );
}