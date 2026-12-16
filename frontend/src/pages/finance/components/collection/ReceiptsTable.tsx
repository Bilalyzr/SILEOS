/** Recent Receipts & Cheque Clearance (F2 Tab 2): filterable register (date
 * range, mode, status) with inline Mark Cleared / Mark Bounced (ConfirmModal)
 * and PermissionGate'd Reverse Receipt with mandatory reason. */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { financeService, type ReceiptRow } from "@/services/financeService";
import { PAYMENT_MODE_LABEL, formatInr, receiptTone, todayIso } from "../finance-helpers";

type Action = { kind: "clear" | "bounce" | "reverse"; receipt: ReceiptRow } | null;

export function ReceiptsTable({ iid }: { iid: number }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState("");
  const [mode, setMode] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState(todayIso());
  const [action, setAction] = useState<Action>(null);
  const [reason, setReason] = useState("");
  const [bounceFee, setBounceFee] = useState("");
  const [pending, setPending] = useState(false);

  const query = useQuery({
    queryKey: ["finance-receipts", iid, status, mode, from, to],
    queryFn: () =>
      financeService.receipts(iid, {
        status: status || undefined,
        payment_mode: mode || undefined,
        date_from: from || undefined,
        date_to: to || undefined,
      }),
  });

  const done = (msg: string) => {
    toast.success(msg);
    void qc.invalidateQueries({ queryKey: ["finance-receipts", iid] });
    void qc.invalidateQueries({ queryKey: ["finance-invoices", iid] });
  };
  const fail = (e: unknown) =>
    toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Action failed");

  const runAction = async () => {
    if (!action) return;
    if (action.kind === "reverse" && !reason.trim()) {
      toast.error("A reversal reason is mandatory");
      return;
    }
    setPending(true);
    try {
      if (action.kind === "clear") {
        await financeService.clearCheque(iid, action.receipt.id);
        done("Cheque marked cleared — invoices credited");
      } else if (action.kind === "bounce") {
        await financeService.bounceCheque(iid, action.receipt.id, Number(bounceFee) || 0);
        done("Cheque marked bounced — balance restored");
      } else {
        await financeService.reverseReceipt(iid, action.receipt.id, reason.trim());
        done("Receipt reversed");
      }
      setAction(null);
      setReason("");
      setBounceFee("");
    } catch (e: unknown) {
      fail(e);
    } finally {
      setPending(false);
    }
  };

  const columns: DataTableColumn<ReceiptRow>[] = [
    { key: "receipt_number", header: "Receipt" },
    { key: "collected_at", header: "Date", render: (r) => (r.collected_at ? r.collected_at.slice(0, 10) : "—") },
    {
      key: "student", header: "Student",
      render: (r) => `M-${r.student_member_id}`,
    },
    { key: "payment_mode", header: "Mode", render: (r) => PAYMENT_MODE_LABEL[r.payment_mode] ?? r.payment_mode },
    {
      key: "cheque", header: "Cheque",
      render: (r) => (r.cheque ? `${r.cheque.cheque_no || "—"} · ${r.cheque.bank || "—"}` : "—"),
      searchValue: (r) => `${r.cheque?.cheque_no ?? ""} ${r.cheque?.bank ?? ""}`,
    },
    { key: "total_amount", header: "Amount", render: (r) => <span className="tabular-nums">{formatInr(r.total_amount)}</span> },
    { key: "collected_by_name", header: "Cashier" },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={receiptTone(r.status).toLowerCase()} label={r.status.replace("_", " ")} /> },
    {
      key: "actions", header: "",
      render: (r) => (
        <div className="flex justify-end gap-1">
          {r.status === "PENDING_CLEARANCE" && r.payment_mode === "CHEQUE_DD" ? (
            <>
              <Button variant="outline" size="sm" onClick={() => setAction({ kind: "clear", receipt: r })}>Mark Cleared</Button>
              <Button variant="outline" size="sm" className="text-rose-600" onClick={() => setAction({ kind: "bounce", receipt: r })}>Mark Bounced</Button>
            </>
          ) : null}
          <PermissionGate permission="finance.receipts.reverse">
            {r.status === "POSTED" ? (
              <Button variant="outline" size="sm" className="text-rose-600" onClick={() => setAction({ kind: "reverse", receipt: r })}>
                Reverse
              </Button>
            ) : null}
          </PermissionGate>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3 rounded-xl bg-white p-3" style={{ border: "1px solid #e4e7ec" }}>
        <label className="text-xs text-ink-600">
          <span className="mb-1 block">From</span>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-36" />
        </label>
        <label className="text-xs text-ink-600">
          <span className="mb-1 block">To</span>
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-36" />
        </label>
        <label className="text-xs text-ink-600">
          <span className="mb-1 block">Mode</span>
          <select
            value={mode} aria-label="Payment mode filter"
            className="rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #e4e7ec" }}
            onChange={(e) => setMode(e.target.value)}
          >
            <option value="">All modes</option>
            {Object.entries(PAYMENT_MODE_LABEL).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="text-xs text-ink-600">
          <span className="mb-1 block">Status</span>
          <select
            value={status} aria-label="Receipt status filter"
            className="rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #e4e7ec" }}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All statuses</option>
            <option value="POSTED">Posted</option>
            <option value="PENDING_CLEARANCE">Pending Clearance</option>
            <option value="REVERSED">Reversed</option>
          </select>
        </label>
      </div>

      <DataTable<ReceiptRow>
        rows={query.data ?? []}
        loading={query.isLoading}
        rowKey={(r) => r.id}
        searchKeys={["receipt_number", "collected_by_name"]}
        searchPlaceholder="Search receipt / cashier…"
        exportCsv={{ filename: `receipts-${iid}` }}
        emptyTitle="No receipts"
        emptyDescription="Receipts appear as soon as payments are recorded."
        columns={columns}
      />

      <ConfirmModal
        open={action !== null}
        title={
          action?.kind === "clear" ? "Mark cheque cleared?" :
          action?.kind === "bounce" ? "Mark cheque bounced?" :
          "Reverse receipt?"
        }
        message={
          <div>
            <p>
              {action?.kind === "clear"
                ? `${action.receipt.receipt_number} — the allocated invoices will be credited now.`
                : action?.kind === "bounce"
                  ? `${action?.receipt.receipt_number} — nothing was credited; the pending allocation is reversed.`
                  : `${action?.receipt.receipt_number} — an immutable REVERSAL entry will restore the dues.`}
            </p>
            {action?.kind === "bounce" ? (
              <label className="mt-2 block text-xs text-ink-600">
                <span className="mb-1 block">Bounce fee (₹, optional)</span>
                <Input type="number" min={0} value={bounceFee} onChange={(e) => setBounceFee(e.target.value)} placeholder="500" />
              </label>
            ) : null}
            {action?.kind === "reverse" ? (
              <label className="mt-2 block text-xs text-ink-600">
                <span className="mb-1 block">Reversal reason (mandatory)</span>
                <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Duplicate entry / wrong invoice…" />
              </label>
            ) : null}
          </div>
        }
        confirmLabel={action?.kind === "clear" ? "Mark Cleared" : action?.kind === "bounce" ? "Mark Bounced" : "Reverse"}
        danger={action?.kind !== "clear"}
        pending={pending}
        onConfirm={() => void runAction()}
        onCancel={() => { setAction(null); setReason(""); setBounceFee(""); }}
      />
    </div>
  );
}
