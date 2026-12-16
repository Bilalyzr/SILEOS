/**
 * Student Fee Self-Service Portal (F5) — /student/fees
 * Clean summary strip + pending installments + payment history + receipts.
 * Wires to financeService.myFinance() backend.
 */
import React from "react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Printer, Download, CreditCard, Award, Shield } from "lucide-react";
import { CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { financeService } from "@/services/financeService";
import { formatInr, formatCompact } from "@/pages/finance/components/finance-helpers";
import { Button } from "@/components/ui/button";
import { WorkspaceFrame, useWorkspace } from "@/pages/campus/workspace-helpers";
import { usePermission } from "@/auth/rbac/usePermission";

export function StudentFeesPage() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const iid = ws?.institutionId;

  const myFinance = useQuery({
    queryKey: ["student-fees", iid],
    queryFn: () => iid ? financeService.myFinance(iid) : null,
    enabled: !!iid,
  });
  const [activeTab, setActiveTab] = useState<"overview" | "installments" | "receipts" | "refunds">("overview");

  if (loading || !iid) return <CampusOsLoading label="Loading your fee portal…" />;

  const data = myFinance.data;
  const isLoading = myFinance.isLoading;

  if (isLoading) return <CampusOsLoading label="Loading your fee details…" />;

  if (!data) {
    return (
      <WorkspaceFrame
        role={role}
        ws={ws}
        loading={false}
        permission="finance.fees.view"
        title="My Fees"
        subtitle="Your fee accounts, invoices and receipts."
      >
        <div className="rounded-xl bg-white p-8 text-center" style={{ border: "1px solid #e4e7ec" }}>
          <p className="text-sm text-ink-500">No fee data available yet.</p>
        </div>
      </WorkspaceFrame>
    );
  }

  const clearance = data.clearance;
  const invoices = data.invoices ?? [];
  const receipts = data.receipts ?? [];

  // --- Summary Stats ---
  const totalBilled = invoices.reduce((sum, i) => sum + (i.net_payable ?? 0), 0);
  const totalPaid = invoices.reduce((sum, i) => sum + (i.paid_amount ?? 0), 0);
  const balanceDue = clearance.total_due ?? 0;
  const activeConcessions = invoices.reduce((sum, i) => sum + (i.concession_amount ?? 0), 0);

  // --- Tabs ---
  const TABS = [
    { key: "overview", label: "Overview", icon: <Shield size={14} /> },
    { key: "installments", label: "Installments & Invoices", icon: <CreditCard size={14} /> },
    { key: "receipts", label: "Payment History", icon: <CreditCard size={14} /> },
    { key: "refunds", label: "Refunds & Rebates", icon: <Award size={14} /> },
  ] as const;

  // --- Computed Data ---
  const pendingInvoices = invoices.filter((i) => i.status !== "PAID" && i.status !== "VOIDED");
  const overdueInvoices = invoices.filter((i) => i.status === "OVERDUE");
  const partialInvoices = invoices.filter((i) => i.status === "PARTIALLY_PAID");

  const renderOverviewTab = () => {
    return (
      <div>
        {/* Summary Strip */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-6">
          <SummaryCard
            label="Total Billed"
            value={formatCompact(totalBilled)}
            icon={<Shield size={18} className="text-emerald-600" />}
            tone="good"
          />
          <SummaryCard
            label="Total Paid"
            value={formatCompact(receipts.reduce((s, r) => s + (r.total_amount ?? 0), 0))}
            icon={<CreditCard size={18} className="text-emerald-600" />}
            tone="good"
          />
          <SummaryCard
            label="Balance Due"
            value={formatCompact(clearance.total_due ?? 0)}
            icon={<Shield size={18} className="text-rose-600" />}
            tone={clearance.total_due > 0 ? "bad" : "good"}
            delta={clearance.total_due > 0 ? `${invoices.filter((i) => i.status === "OVERDUE").length} overdue` : undefined}
          />
          <SummaryCard
            label="Active Concessions"
            value={formatInr(activeConcessions)}
            icon={<Award size={18} className="text-amber-600" />}
            tone="neutral"
          />
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 mb-6">
          <StatTile
            label="Total Invoices"
            value={invoices.length}
            subtitle={<span>{overdueInvoices.length} overdue · {partialInvoices.length} partial</span>}
            icon={<Award size={20} className="text-ink-500" />}
          />
          <StatTile
            label="Clearance Status"
            value={clearance.hostel_cleared && clearance.exam_fee_cleared ? "All Clear" : "Holds Active"}
            subtitle={
              <span>
                Hostel: {clearance.hostel_cleared ? "✓" : "✗"} ·{" "}
                Exam: {clearance.exam_fee_cleared ? "✓" : "✗"} ·{" "}
                Transport: {clearance.transport_due === 0 ? "✓" : "✗"}
              </span>
            }
            icon={<Shield size={20} className={clearance.hostel_cleared && clearance.exam_fee_cleared ? "text-emerald-600" : "text-rose-600"} />}
          />
          <StatTile
            label="Next Due"
            value={pendingInvoices.length > 0
              ? new Date(Math.min(...pendingInvoices.map((i) => new Date(i.due_date).getTime()))).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
              : "—"}
            subtitle={pendingInvoices.length > 0 ? `Due: ${formatInr(Math.min(...pendingInvoices.map((i) => i.balance_due ?? 0)))}` : "All caught up"}
            icon={<CreditCard size={20} className="text-ink-500" />}
          />
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap gap-3 mb-6">
          <Link
            to={`/finance/collection?studentId=${data.invoices?.[0]?.student_member_id || ""}`}
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white transition-colors"
            style={{ background: "#ff751f", borderRadius: "8px", height: "40px" }}
          >
            <CreditCard size={14} /> Pay Now
          </Link>
          <Button variant="outline" size="sm" onClick={() => setActiveTab("installments")}>
            View Installments
          </Button>
          <Button variant="outline" size="sm" onClick={() => setActiveTab("receipts")}>
            Download Receipts
          </Button>
        </div>
      </div>
    );
  };

  const renderInstallmentsTab = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-ink-900">Pending Installments & Invoices</h3>
        <span className="text-sm text-ink-500">{pendingInvoices.length} pending · {overdueInvoices.length} overdue</span>
      </div>

      <InstallmentsTable
        invoices={pendingInvoices}
        onPayClick={(invoice) => setActiveTab("overview")}
      />
    </div>
  );

  const renderReceiptsTab = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-ink-900">Payment History & Receipts</h3>
        <span className="text-sm text-ink-500">{receipts.length} receipts</span>
      </div>

      <ReceiptsTable receipts={receipts} />
    </div>
  );

  const renderRefundsTab = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-ink-900">Refunds & Rebates</h3>
        <span className="text-sm text-ink-500">Track security deposits, excess payments & withdrawals</span>
      </div>
      <div className="rounded-xl bg-white p-6" style={{ border: "1px solid #e4e7ec" }}>
        <p className="text-sm text-ink-500">Refund tracking will appear here once the refund backend endpoints are wired to the student portal.</p>
        <p className="mt-2 text-xs text-ink-400">Types: Security Deposit · Excess Payment · Withdrawal Refund · Mess Rebate</p>
      </div>
    </div>
  );

  return (
    <WorkspaceFrame
      role={role}
      ws={ws}
      loading={false}
      permission="finance.fees.view"
      title="My Fees"
      subtitle="Your fee accounts, installments, receipts and concessions — all in one place."
    >
      {/* Tab Bar */}
      <div className="flex flex-wrap gap-2 mb-6" role="tablist" aria-label="Fee portal sections">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={activeTab === t.key}
            className={`flex items-center gap-1.5 rounded-pill px-4 py-1.5 text-sm font-medium transition ${
              activeTab === t.key
                ? "bg-ink-900 text-white"
                : "border border-ink-900/15 bg-limestone-50 text-ink-800 hover:bg-limestone-100"
            }`}
            onClick={() => setActiveTab(t.key)}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === "overview" && renderOverviewTab()}
      {activeTab === "installments" && renderInstallmentsTab()}
      {activeTab === "receipts" && renderReceiptsTab()}
      {activeTab === "refunds" && renderRefundsTab()}
    </WorkspaceFrame>
  );

  // --- Helper Components ---
  function SummaryCard({
    label,
    value,
    icon,
    tone = "neutral",
    delta,
  }: {
    label: string;
    value: string;
    icon: React.ReactNode;
    tone?: "good" | "bad" | "neutral";
    delta?: string;
  }) {
    return (
      <div className="rounded-xl bg-white p-4" style={{ border: "1px solid #e4e7ec" }}>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-ink-500">{label}</p>
            <p className="mt-1 text-2xl font-semibold text-ink-900 tabular-nums">{value}</p>
          </div>
          <div className="p-2 rounded-lg" style={{ background: tone === "good" ? "#ecfdf5" : tone === "bad" ? "#fef2f2" : "#f5f5f5" }}>
            {icon}
          </div>
        </div>
        {delta ? (
          <p className="mt-2 text-xs font-medium" style={{ color: tone === "good" ? "#059669" : tone === "bad" ? "#dc2626" : "#64748b" }}>
            {delta}
          </p>
        ) : null}
      </div>
    );
  }

  function StatTile({
    label,
    value,
    subtitle,
    icon,
  }: {
    label: string;
    value: string | number;
    subtitle?: React.ReactNode;
    icon: React.ReactNode;
  }) {
    return (
      <div className="rounded-xl bg-white p-4" style={{ border: "1px solid #e4e7ec" }}>
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-ink-500">{label}</p>
            <p className="mt-1 text-xl font-semibold text-ink-900">{value}</p>
          </div>
          <div className="p-2 rounded-lg bg-limestone-100">{icon}</div>
        </div>
        {subtitle && <p className="mt-2 text-xs text-ink-500">{subtitle}</p>}
      </div>
    );
  }

  function InstallmentsTable({
    invoices,
    onPayClick,
  }: {
    invoices: any[];
    onPayClick: (inv: any) => void;
  }) {
    return (
      <div className="overflow-x-auto rounded-xl" style={{ border: "1px solid #e4e7ec" }}>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider text-ink-400 bg-limestone-50">
              <th className="py-2 px-3">Invoice</th>
              <th className="py-2 px-3">Due Date</th>
              <th className="py-2 px-3">Status</th>
              <th className="py-2 px-3">Fee Heads</th>
              <th className="py-2 px-3 text-right">Balance</th>
              <th className="py-2 px-3" />
            </tr>
          </thead>
          <tbody>
            {invoices.length === 0 ? (
              <tr><td colSpan={6} className="py-8 text-center text-ink-500">No pending installments — all caught up!</td></tr>
            ) : (
              invoices.map((inv: any, idx: number) => (
                <tr key={idx} className={`border-t ${inv.status === "OVERDUE" ? "bg-rose-50" : ""}`} style={{ borderTopColor: "#f1f3f5" }}>
                  <td className="py-3 px-3 font-medium text-ink-800">{inv.invoice_number}</td>
                  <td className="py-3 px-3 text-ink-600">{inv.due_date}</td>
                  <td className="py-3 px-3"><StatusBadge status={inv.status.toLowerCase()} label={inv.status} /></td>
                  <td className="py-3 px-3 text-sm text-ink-600">
                    {inv.line_items?.map((li: any, i: number) => (
                      <div key={i} className="text-xs">{li.description}: {formatInr(li.amount)}</div>
                    ))}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums font-medium text-ink-900">{formatInr(inv.balance_due ?? 0)}</td>
                  <td className="py-3 px-3 text-right">
                    <Button variant="outline" size="sm" onClick={() => alert(`Pay ${inv.invoice_number}`)} className="text-xs">
                      Pay Online
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    );
  }

  function ReceiptsTable({ receipts }: { receipts: any[] }) {
    return (
      <div className="overflow-x-auto rounded-xl" style={{ border: "1px solid #e4e7ec" }}>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider text-ink-400 bg-limestone-50">
              <th className="py-2 px-3">Receipt No</th>
              <th className="py-2 px-3">Date</th>
              <th className="py-2 px-3">Mode</th>
              <th className="py-2 px-3 text-right">Amount</th>
              <th className="py-2 px-3">Status</th>
              <th className="py-2 px-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {receipts.length === 0 ? (
              <tr><td colSpan={6} className="py-8 text-center text-ink-500">No payment receipts yet.</td></tr>
            ) : (
              receipts.map((r: any, idx: number) => (
                <tr key={idx} className="border-t" style={{ borderTopColor: "#f1f3f5" }}>
                  <td className="py-2 px-3 font-medium text-ink-800">{r.receipt_number}</td>
                  <td className="py-2 px-3 text-ink-600">{r.collected_at ? new Date(r.collected_at).toLocaleDateString("en-IN") : "—"}</td>
                  <td className="py-2 px-3 text-ink-600">{r.payment_mode}</td>
                  <td className="py-2 px-3 text-right tabular-nums font-medium text-ink-800">{formatInr(r.total_amount)}</td>
                  <td className="py-2 px-3"><StatusBadge status={r.status.toLowerCase().replace("_", "-")} label={r.status.replace("_", " ")} /></td>
                  <td className="py-2 px-3">
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => window.open(`/api/v1/institutions/1/finance/receipts/${r.id}/print`, "_blank")}
                        className="rounded px-2 py-1 text-xs text-ink-600 hover:bg-ink-900/5"
                        title="View & Print"
                      >
                        <Printer size={14} />
                      </button>
                      <button
                        onClick={() => window.open(`/api/v1/institutions/1/finance/receipts/${r.id}/download`, "_blank")}
                        className="rounded px-2 py-1 text-xs text-ink-600 hover:bg-ink-900/5"
                        title="Download PDF"
                      >
                        <Download size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    );
  }
}