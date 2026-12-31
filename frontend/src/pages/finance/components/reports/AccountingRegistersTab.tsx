import { domContent } from "@/lib/documents/domContent";
/** Accounting & Collection Registers (Tab 2 of Reports): interactive date-range
 * reports with CSV/Print export — Daily Cash Book, Fee Head Summary,
 * Income vs Expense Net Surplus Statement. */
import { useDocumentExport } from "@/lib/documents/useDocumentExport";
import { useState } from "react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { financeService, type CollectionRegisterRow, type FeeHeadSummaryRow, type IncomeExpenseStatement } from "@/services/financeService";
import { formatInr } from "../finance-helpers";

const REPORT_TYPES = [
  { key: "collection", label: "Daily Cash Book / Collection Register" },
  { key: "feehead", label: "Fee Head-wise Collection vs. Pending" },
  { key: "incomeexpense", label: "Income vs Expense Net Surplus" },
] as const;

export function AccountingRegistersTab({
  iid,
}: {
  iid: number;
  onRefresh: () => void;
}) {
  const [reportType, setReportType] = useState<typeof REPORT_TYPES[number]["key"]>("collection");
  const [dateFrom, setDateFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(false);
  const [collectionData, setCollectionData] = useState<CollectionRegisterRow[]>([]);
  const [feeHeadData, setFeeHeadData] = useState<FeeHeadSummaryRow[]>([]);
  const [incomeExpenseData, setIncomeExpenseData] = useState<IncomeExpenseStatement | null>(null);

  const today = new Date().toISOString().slice(0, 10);

  const runReport = async () => {
    if (!dateFrom || !dateTo) {
      toast.error("Select both dates");
      return;
    }
    setLoading(true);
    try {
      if (reportType === "collection") {
        const data = await financeService.collectionRegister(iid, dateFrom, dateTo);
        setCollectionData(data);
      } else if (reportType === "feehead") {
        const data = await financeService.feeHeadSummary(iid, dateFrom, dateTo);
        setFeeHeadData(data);
      } else {
        const data = await financeService.incomeExpense(iid, dateFrom, dateTo);
        setIncomeExpenseData(data);
      }
      toast.success("Report generated");
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Report failed");
    } finally {
      setLoading(false);
    }
  };

  const exportCsv = () => {
    let rows: Record<string, unknown>[] = [];
    let filename = "";
    if (reportType === "collection") {
      rows = collectionData.map((r) => ({ ...r }));
      filename = `collection-register-${iid}`;
    } else if (reportType === "feehead") {
      rows = feeHeadData.map((r) => ({ ...r }));
      filename = `feehead-summary-${iid}`;
    } else {
      rows = incomeExpenseData ? [{ ...incomeExpenseData }] : [];
      filename = `income-expense-${iid}`;
    }
    if (rows.length === 0) {
      toast.error("No data to export");
      return;
    }
    const headers = Object.keys(rows[0]);
    const csv = [headers.join(","), ...rows.map((r) => headers.map((h) => `"${String(r[h] ?? "").replace(/"/g, '""')}"`).join(","))].join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${filename}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const reportHtml = () => {
    let html = `<html><head><title>Report</title><style>body{font-family:Arial;padding:20px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #ddd;padding:8px;text-align:left}th{background:#f5f5f5}.text-right{text-align:right}</style></head><body>`;
    if (reportType === "collection") {
      html += `<h2>Daily Cash Book / Collection Register</h2><p>${dateFrom} to ${dateTo}</p>`;
      html += `<table><thead><tr><th>Date</th><th>Receipt No</th><th>Student</th><th>Fee Head</th><th>Mode</th><th class="text-right">Amount</th></tr></thead><tbody>`;
      collectionData.forEach((r) => {
        html += `<tr><td>${r.date}</td><td>${r.receipt_number}</td><td>M-${r.student_member_id}</td><td>${r.fee_head}</td><td>${r.mode}</td><td class="text-right">${formatInr(r.amount)}</td></tr>`;
      });
    } else if (reportType === "feehead") {
      html += `<h2>Fee Head-wise Collection vs. Pending</h2><p>${dateFrom} to ${dateTo}</p>`;
      html += `<table><thead><tr><th>Fee Head</th><th class="text-right">Collected</th><th class="text-right">Pending</th><th class="text-right">Total</th></tr></thead><tbody>`;
      feeHeadData.forEach((r) => {
        html += `<tr><td>${r.fee_head}</td><td class="text-right">${formatInr(r.collected)}</td><td class="text-right">${formatInr(r.pending)}</td><td class="text-right">${formatInr(r.total)}</td></tr>`;
      });
    } else {
      if (incomeExpenseData) {
        html += `<h2>Income vs Expense Net Surplus</h2><p>${dateFrom} to ${dateTo}</p>`;
        html += `<table><tr><td>Income</td><td class="text-right">${formatInr(incomeExpenseData.income)}</td></tr>`;
        html += `<tr><td>Expense</td><td class="text-right">${formatInr(incomeExpenseData.expense)}</td></tr>`;
        html += `<tr style="font-weight:bold"><td>Net Surplus</td><td class="text-right">${formatInr(incomeExpenseData.net_surplus)}</td></tr>`;
      }
    }
    html += `</tbody></table></body></html>`;
    return html;
  };
  const { exportPdf, exportDocx } = useDocumentExport();
  const reportTitle = () => REPORT_TYPES.find((t) => t.key === reportType)?.label ?? "Finance Report";
  const wordReport = () => exportDocx({ docCode: "FIN", documentTitle: reportTitle() }, () => {
    const holder = document.createElement("div");
    holder.innerHTML = reportHtml();
    return domContent(holder);
  });
  const printReport = () => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    printWindow.document.write(reportHtml());
    printWindow.document.close();
    void exportPdf({ docCode: "FIN", documentTitle: reportTitle() }, printWindow);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Report type">
        {REPORT_TYPES.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={reportType === t.key}
            className={`rounded-pill px-4 py-1.5 text-sm font-medium transition ${
              reportType === t.key ? "bg-ink-900 text-white" : "border border-ink-900/15 bg-limestone-50 text-ink-800 hover:bg-limestone-100"
            }`}
            onClick={() => setReportType(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-xl bg-white p-3" style={{ border: "1px solid #e4e7ec" }}>
        <label className="text-xs text-ink-600">
          <span className="mb-1 block">From</span>
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} max={today} />
        </label>
        <label className="text-xs text-ink-600">
          <span className="mb-1 block">To</span>
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} max={today} />
        </label>
        <Button size="sm" disabled={loading} onClick={() => void runReport()}>
          {loading ? "Generating…" : "Generate Report"}
        </Button>
        <Button variant="outline" size="sm" onClick={exportCsv}>Export CSV</Button>
        <Button variant="outline" size="sm" onClick={printReport}>Print</Button>
        <Button variant="outline" size="sm" onClick={wordReport}>Word</Button>
      </div>

      {reportType === "collection" ? (
        <DataTable<CollectionRegisterRow>
          rows={collectionData}
          loading={loading}
          rowKey={(r) => `${r.receipt_number}|${r.fee_head}|${r.date}`}
          searchKeys={["receipt_number", "fee_head", "mode"]}
          searchPlaceholder="Search receipt / fee head / mode…"
          exportCsv={{ filename: `collection-register-${iid}` }}
          emptyTitle="No collections in this range"
          columns={[
            { key: "date", header: "Date" },
            { key: "receipt_number", header: "Receipt No" },
            { key: "student_member_id", header: "Student", render: (r) => `M-${r.student_member_id}` },
            { key: "fee_head", header: "Fee Head" },
            { key: "mode", header: "Mode" },
            { key: "amount", header: "Amount", render: (r) => <span className="tabular-nums">{formatInr(r.amount)}</span> },
          ] as DataTableColumn<CollectionRegisterRow>[]}
        />
      ) : reportType === "feehead" ? (
        <DataTable<FeeHeadSummaryRow>
          rows={feeHeadData}
          loading={loading}
          rowKey={(r) => r.fee_head}
          searchKeys={["fee_head"]}
          searchPlaceholder="Search fee head…"
          exportCsv={{ filename: `feehead-summary-${iid}` }}
          emptyTitle="No fee head data in this range"
          columns={[
            { key: "fee_head", header: "Fee Head" },
            { key: "collected", header: "Collected", render: (r) => <span className="tabular-nums">{formatInr(r.collected)}</span> },
            { key: "pending", header: "Pending", render: (r) => <span className="tabular-nums">{formatInr(r.pending)}</span> },
            { key: "total", header: "Total", render: (r) => <span className="tabular-nums font-medium">{formatInr(r.total)}</span> },
          ] as DataTableColumn<FeeHeadSummaryRow>[]}
        />
      ) : (
        <div className="rounded-xl bg-white p-4" style={{ border: "1px solid #e4e7ec" }}>
          {loading ? (
            <p className="text-center text-ink-500">Generating statement…</p>
          ) : incomeExpenseData ? (
            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard label="Income" value={formatInr(incomeExpenseData.income)} tone="approved" />
              <StatCard label="Expense" value={formatInr(incomeExpenseData.expense)} tone="rejected" />
              <StatCard label="Net Surplus" value={formatInr(incomeExpenseData.net_surplus)} strong tone={incomeExpenseData.net_surplus >= 0 ? "approved" : "rejected"} />
            </div>
          ) : (
            <p className="text-center text-ink-500">Select date range and generate report</p>
          )}
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, tone, strong }: { label: string; value: string; tone?: "approved" | "rejected"; strong?: boolean }) {
  return (
    <div className="rounded-xl bg-white p-3 text-center" style={{ border: "1px solid #e4e7ec" }}>
      <p className="text-xs uppercase tracking-wider text-ink-500">{label}</p>
      <p className={`mt-1 tabular-nums font-semibold ${strong ? "text-xl" : "text-lg"} ${tone === "approved" ? "text-emerald-700" : tone === "rejected" ? "text-rose-700" : "text-ink-900"}`}>
        {value}
      </p>
    </div>
  );
}
