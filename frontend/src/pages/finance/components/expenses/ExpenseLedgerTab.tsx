/** Expense Ledger & Approvals (Tab 1): filterable table with Record Expense modal,
 * approval workflow (Pending → Approved → Paid), Reject action. */
import { useState } from "react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { financeService, type ExpenseRecord, type FinanceVendor, type PaymentMode } from "@/services/financeService";
import { formatInr, EXPENSE_CATEGORY_LABEL, expenseApprovalTone } from "../finance-helpers";
import { StatusBadge } from "@/components/shared/StatusBadge";

export function ExpenseLedgerTab({
  iid,
  expenses,
  loading,
  vendors,
  onChanged,
}: {
  iid: number;
  expenses: ExpenseRecord[];
  loading: boolean;
  vendors: FinanceVendor[];
  onChanged: () => void;
}) {
  const [drawer, setDrawer] = useState<ExpenseRecord | null>(null);
  const [newExpense, setNewExpense] = useState<{
    expense_date: string; category: string; vendor_id: number; description: string;
    amount: string; payment_mode: PaymentMode; source_module: "MANUAL" | "TRANSPORT" | "HOSTEL";
  }>({
    expense_date: "",
    category: "OTHER",
    vendor_id: 0,
    description: "",
    amount: "",
    payment_mode: "BANK_TRANSFER",
    source_module: "MANUAL",
  });
  const [pending, setPending] = useState(false);
  const [action, setAction] = useState<{ kind: "approve" | "pay" | "reject"; expense: ExpenseRecord } | null>(null);
  const [payRef, setPayRef] = useState("");

  const today = new Date().toISOString().slice(0, 10);

  const openDrawer = (exp: ExpenseRecord) => setDrawer(exp);
  const closeDrawer = () => setDrawer(null);

  const submitExpense = async () => {
    if (!newExpense.expense_date || !newExpense.amount || !newExpense.description.trim()) {
      toast.error("Date, amount, and description are required");
      return;
    }
    setPending(true);
    try {
      await financeService.createExpense(iid, {
        expense_date: newExpense.expense_date,
        category: newExpense.category,
        vendor_id: newExpense.vendor_id || undefined,
        description: newExpense.description,
        amount: Number(newExpense.amount),
        payment_mode: newExpense.payment_mode,
        source_module: newExpense.source_module,
      });
      toast.success("Expense recorded");
      setNewExpense({ expense_date: today, category: "OTHER", vendor_id: 0, description: "", amount: "", payment_mode: "BANK_TRANSFER", source_module: "MANUAL" });
      onChanged();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Creation failed");
    } finally {
      setPending(false);
    }
  };

  const runAction = async () => {
    if (!action) return;
    if (action.kind === "pay" && !payRef.trim()) {
      toast.error("Payout reference is mandatory");
      return;
    }
    setPending(true);
    try {
      if (action.kind === "approve") {
        await financeService.expenseReview(iid, action.expense.id, { status: "APPROVED" });
        toast.success("Expense approved");
      } else if (action.kind === "pay") {
        await financeService.expensePay(iid, action.expense.id, { bank_ref: payRef });
        toast.success("Expense marked paid");
      } else {
        await financeService.expenseReview(iid, action.expense.id, { status: "REJECTED" });
        toast.success("Expense rejected");
      }
      setAction(null);
      setPayRef("");
      onChanged();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Action failed");
    } finally {
      setPending(false);
    }
  };

  const columns: DataTableColumn<ExpenseRecord>[] = [
    { key: "voucher_no", header: "Voucher" },
    { key: "expense_date", header: "Date" },
    { key: "category", header: "Category", render: (r) => EXPENSE_CATEGORY_LABEL[r.category] ?? r.category },
    { key: "vendor_id", header: "Vendor", render: (r) => vendors.find((v) => v.id === r.vendor_id)?.name ?? (r.vendor_id ? `#${r.vendor_id}` : "—") },
    { key: "description", header: "Description", render: (r) => r.description.slice(0, 50) + (r.description.length > 50 ? "…" : "") },
    { key: "amount", header: "Amount", render: (r) => <span className="tabular-nums">{formatInr(r.amount)}</span> },
    { key: "payment_mode", header: "Mode" },
    { key: "source_module", header: "Source" },
    { key: "approval_status", header: "Status", render: (r) => <StatusBadge status={expenseApprovalTone(r.approval_status).toLowerCase()} label={r.approval_status} /> },
    {
      key: "actions", header: "",
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Button variant="outline" size="sm" onClick={() => openDrawer(r)}>View</Button>
          {r.approval_status === "PENDING" ? (
            <>
              <PermissionGate permission="finance.expenses.approve">
                <Button variant="outline" size="sm" onClick={() => setAction({ kind: "approve", expense: r })}>Approve</Button>
              </PermissionGate>
              <PermissionGate permission="finance.expenses.approve">
                <Button variant="outline" size="sm" className="text-rose-600" onClick={() => setAction({ kind: "reject", expense: r })}>Reject</Button>
              </PermissionGate>
            </>
          ) : r.approval_status === "APPROVED" ? (
            <PermissionGate permission="finance.expenses.manage">
              <Button variant="outline" size="sm" onClick={() => setAction({ kind: "pay", expense: r })}>Mark Paid</Button>
            </PermissionGate>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-sm font-semibold text-ink-strong">Expense Ledger & Approvals</h3>
        <Button size="sm" onClick={() => { setNewExpense({ ...newExpense, expense_date: today }); setDrawer({ id: 0, expense_date: today, category: "OTHER", vendor_id: null, description: "", amount: 0, payment_mode: "BANK_TRANSFER", source_module: "MANUAL", approval_status: "PENDING", approved_by: null, approved_at: null, paid_by: null, paid_at: null, bank_ref: "", created_by: 0, created_at: null } as ExpenseRecord); }}>
          + Record Expense
        </Button>
      </div>

      <DataTable<ExpenseRecord>
        rows={expenses}
        loading={loading}
        rowKey={(r) => r.id}
        searchKeys={["voucher_no", "description"]}
        searchPlaceholder="Search voucher / description…"
        filters={[
          {
            key: "approval_status", label: "Status",
            options: ["PENDING", "APPROVED", "PAID", "REJECTED"].map((v) => ({ label: v, value: v })),
            predicate: (row, value) => row.approval_status === value,
          },
          {
            key: "category", label: "Category",
            options: Object.entries(EXPENSE_CATEGORY_LABEL).map(([v, l]) => ({ label: l, value: v })),
            predicate: (row, value) => row.category === value,
          },
          {
            key: "source_module", label: "Source Module",
            options: ["MANUAL", "TRANSPORT", "HOSTEL"].map((v) => ({ label: v, value: v })),
            predicate: (row, value) => row.source_module === value,
          },
        ]}
        exportCsv={{ filename: `expenses-${iid}` }}
        emptyTitle="No expenses recorded"
        columns={columns}
      />

      {drawer ? (
        <DetailDrawer
          open={true}
          title={drawer.id ? `Expense #{drawer.voucher_no}` : "Record Expense"}
          onClose={closeDrawer}
          footer={
            drawer.id && drawer.approval_status === "PENDING" ? (
              <div className="flex justify-end gap-2">
                <PermissionGate permission="finance.expenses.approve">
                  <Button variant="outline" size="sm" onClick={() => setAction({ kind: "approve", expense: drawer })}>
                    Approve
                  </Button>
                </PermissionGate>
                <PermissionGate permission="finance.expenses.approve">
                  <Button variant="outline" size="sm" className="text-rose-600" onClick={() => setAction({ kind: "reject", expense: drawer })}>
                    Reject
                  </Button>
                </PermissionGate>
              </div>
            ) : drawer.id && drawer.approval_status === "APPROVED" ? (
              <div className="flex justify-end gap-2">
                <PermissionGate permission="finance.expenses.manage">
                  <Button variant="outline" size="sm" onClick={() => setAction({ kind: "pay", expense: drawer })}>
                    Mark Paid
                  </Button>
                </PermissionGate>
              </div>
            ) : drawer.id === 0 ? (
              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={closeDrawer}>Cancel</Button>
                <Button size="sm" disabled={pending || !newExpense.expense_date || !newExpense.amount || !newExpense.description.trim()} onClick={() => void submitExpense()}>
                  {pending ? "Saving…" : "Record Expense"}
                </Button>
              </div>
            ) : null
          }
        >
          {drawer.id === 0 ? (
            <div className="space-y-3">
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Expense Date</span>
                <Input type="date" value={newExpense.expense_date} onChange={(e) => setNewExpense({ ...newExpense, expense_date: e.target.value })} />
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Category</span>
                <select
                  value={newExpense.category}
                  onChange={(e) => setNewExpense({ ...newExpense, category: e.target.value })}
                  className="w-full rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #e4e7ec" }}
                >
                  {Object.entries(EXPENSE_CATEGORY_LABEL).map(([v, l]) => (
                    <option key={v} value={v}>{l}</option>
                  ))}
                </select>
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Vendor (optional)</span>
                <select
                  value={String(newExpense.vendor_id)}
                  onChange={(e) => setNewExpense({ ...newExpense, vendor_id: e.target.value ? Number(e.target.value) : 0 })}
                  className="w-full rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #e4e7ec" }}
                >
                  <option value="0">— No vendor —</option>
                  {vendors.map((v) => <option key={v.id} value={v.id}>{v.name} ({v.category})</option>)}
                </select>
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Description</span>
                <Input value={newExpense.description} onChange={(e) => setNewExpense({ ...newExpense, description: e.target.value })} placeholder="Electricity bill / Maintenance / Lab supplies…" />
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Amount (₹)</span>
                <Input type="number" min={1} step={0.01} value={newExpense.amount} onChange={(e) => setNewExpense({ ...newExpense, amount: e.target.value })} />
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Payment Mode</span>
                <select
                  value={newExpense.payment_mode}
                  onChange={(e) => setNewExpense({ ...newExpense, payment_mode: e.target.value as typeof newExpense.payment_mode })}
                  className="w-full rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #e4e7ec" }}
                >
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="CARD">Card</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="CHEQUE_DD">Cheque/DD</option>
                  <option value="ONLINE_GATEWAY">Online Gateway</option>
                </select>
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Source Module</span>
                <select
                  value={newExpense.source_module}
                  onChange={(e) => setNewExpense({ ...newExpense, source_module: e.target.value as typeof newExpense.source_module })}
                  className="w-full rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #e4e7ec" }}
                >
                  <option value="MANUAL">Manual</option>
                  <option value="TRANSPORT">Transport</option>
                  <option value="HOSTEL">Hostel</option>
                </select>
              </label>
            </div>
          ) : (
            <div className="space-y-3 text-sm">
              <p><span className="font-medium text-ink-700">Voucher:</span> {drawer.voucher_no}</p>
              <p><span className="font-medium text-ink-700">Date:</span> {drawer.expense_date}</p>
              <p><span className="font-medium text-ink-700">Category:</span> {EXPENSE_CATEGORY_LABEL[drawer.category] ?? drawer.category}</p>
              <p><span className="font-medium text-ink-700">Vendor:</span> {vendors.find((v) => v.id === drawer.vendor_id)?.name ?? (drawer.vendor_id ? `#${drawer.vendor_id}` : "—")}</p>
              <p><span className="font-medium text-ink-700">Description:</span> {drawer.description}</p>
              <p><span className="font-medium text-ink-700">Amount:</span> {formatInr(drawer.amount)}</p>
              <p><span className="font-medium text-ink-700">Mode:</span> {drawer.payment_mode}</p>
              <p><span className="font-medium text-ink-700">Source:</span> {drawer.source_module}</p>
              <StatusBadge status={expenseApprovalTone(drawer.approval_status).toLowerCase()} label={drawer.approval_status} />
            </div>
          )}
        </DetailDrawer>
      ) : null}

      <ConfirmModal
        open={action !== null}
        title={action?.kind === "approve" ? "Approve this expense?" : action?.kind === "pay" ? "Mark expense as paid?" : "Reject this expense?"}
        message={
          <div>
            <p>
              {action?.kind === "approve"
                ? `Expense ${action?.expense.voucher_no} for {formatInr(action?.expense.amount ?? 0)} will be approved.`
                : action?.kind === "pay"
                  ? `Expense ${action?.expense.voucher_no} will be marked PAID. A payout reference is required.`
                  : `The expense will be marked REJECTED.`}
            </p>
            {action?.kind === "pay" ? (
              <label className="mt-2 block text-xs text-ink-600">
                <span className="mb-1 block">Payout reference (UTR / Cheque / UPI ID)</span>
                <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="UTR123456789" />
              </label>
            ) : action?.kind === "reject" ? (
              <label className="mt-2 block text-xs text-ink-600">
                <span className="mb-1 block">Rejection reason (mandatory)</span>
                <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="Not eligible / duplicate…" />
              </label>
            ) : null}
          </div>
        }
        confirmLabel={action?.kind === "approve" ? "Approve" : action?.kind === "pay" ? "Mark Paid" : "Reject"}
        danger={action?.kind !== "approve"}
        pending={pending}
        onConfirm={() => void runAction()}
        onCancel={() => { setAction(null); setPayRef(""); }}
      />
    </div>
  );
}
