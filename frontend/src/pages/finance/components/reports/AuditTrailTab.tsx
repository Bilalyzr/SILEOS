/** Compliance & Audit Trail (Tab 3 of Reports): filterable financial audit log
 * showing every Receipt Reversal, Voided Invoice, Concession/Waiver Approval,
 * Refund Payout, and Counter Closing Variance (actor, timestamp, before/after amount, reason). */
import { useState } from "react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input"
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { financeService, type AuditLogRow } from "@/services/financeService";
import { formatInr } from "../finance-helpers";

const ACTION_FILTERS = [
  "finance.receipt_reversed",
  "finance.invoice_voided",
  "finance.concession_approved",
  "finance.refund_paid",
  "finance.counter_closed",
  "finance.expense_approved",
  "finance.expense_paid",
] as const;

export function AuditTrailTab({
  iid,
  onRefresh,
}: {
  iid: number;
  onRefresh: () => void;
}) {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [actionFilter, setActionFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [auditData, setAuditData] = useState<AuditLogRow[]>([]);

  const today = new Date().toISOString().slice(0, 10);

  const runReport = async () => {
    setLoading(true);
    try {
      const data = await financeService.auditLog(iid, {
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        action_filter: actionFilter || undefined,
      });
      setAuditData(data);
      toast.success(`Found ${data.length} audit entries`);
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Report failed");
    } finally {
      setLoading(false);
    }
  };

  const exportCsv = () => {
    if (auditData.length === 0) {
      toast.error("No data to export");
      return;
    }
    const rows = auditData.map((r) => ({
      id: r.id,
      actor_id: r.actor_id,
      action: r.action,
      detail: r.detail,
      created_at: r.created_at,
    }));
    const headers = Object.keys(rows[0]);
    const csv = [headers.join(","), ...rows.map((r) => headers.map((h) => `"${String(r[h] ?? "").replace(/"/g, '""')}"`).join(","))].join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit-trail-${iid}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 rounded-xl bg-white p-3" style={{ border: "1px solid #e4e7ec" }}>
        <label className="text-xs text-ink-600">
          <span className="mb-1 block">From</span>
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} max={today} />
        </label>
        <label className="text-xs text-ink-600">
          <span className="mb-1 block">To</span>
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} max={today} />
        </label>
        <label className="text-xs text-ink-600">
          <span className="mb-1 block">Action Filter</span>
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="w-56 rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #e4e7ec" }}
          >
            <option value="">All actions</option>
            {ACTION_FILTERS.map((a) => <option key={a} value={a}>{a.replace("finance.", "").replace(/_/g, " ")}</option>)}
          </select>
        </label>
        <Button size="sm" disabled={loading} onClick={() => void runReport()}>
          {loading ? "Loading…" : "Load Audit Log"}
        </Button>
        <Button variant="outline" size="sm" onClick={exportCsv}>Export CSV</Button>
      </div>

      <DataTable<AuditLogRow>
        rows={auditData}
        loading={loading}
        rowKey={(r) => r.id}
        searchKeys={["action", "detail"]}
        searchPlaceholder="Search action / detail…"
        exportCsv={{ filename: `audit-trail-${iid}` }}
        emptyTitle="No audit entries"
        emptyDescription="Adjust date range or action filter to find entries."
        columns={[
          { key: "created_at", header: "Timestamp", render: (r) => r.created_at ? r.created_at.slice(0, 19).replace("T", " ") : "—" },
          { key: "action", header: "Action", render: (r) => r.action.replace("finance.", "").replace(/_/g, " ") },
          { key: "actor_id", header: "Actor", render: (r) => `User #${r.actor_id}` },
          { key: "detail", header: "Detail", render: (r) => {
            // Try to extract amount from detail
            const match = r.detail.match(/₹?([\d,]+\.?\d*)/);
            if (match) {
              return `${r.detail} (${formatInr(Number(match[1].replace(/,/g, '')))}?)`;
            }
            return r.detail;
          }},
        ] as DataTableColumn<AuditLogRow>[]}
      />
    </div>
  );
}

import { useState } from "react";
import { formatInr } from "../finance-helpers";