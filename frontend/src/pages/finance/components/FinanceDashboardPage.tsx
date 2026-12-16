/**
 * Finance Dashboard (F5) — Strict 3-band DashboardCanvas.
 * Band 1: Header + 4 uniform KPI cards
 * Band 2: Primary analytics (2–3 aligned charts, h-[340px])
 * Band 3: Lightweight action strips (max 5 rows, zero full CRUD tables)
 */
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  CanvasHeader,
  KpiStrip,
  AnalyticsGrid,
  ChartTile,
  ColSpan,
  ActionStripCard,
  type CanvasKpi,
  type ActionStripItem,
} from "@/components/analytics/DashboardCanvas";
import { TrendAreaChart, ComparisonBarChart, DistributionDonutChart, type SeriesPoint } from "@/components/analytics";
import { financeService } from "@/services/financeService";
import { formatInr, formatCompact } from "@/pages/finance/components/finance-helpers";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { useState } from "react";

export function FinanceDashboardPage({ iid }: { iid: number }) {
  const [range, setRange] = useState<"7D" | "30D" | "Term" | "YTD">("30D");

  // Fetch finance self-view for KPIs and trends
  const myFinance = useQuery({
    queryKey: ["finance-my", iid, range],
    queryFn: () => financeService.myFinance(iid),
  });

  // Fetch fee head summary for charts
  const feeHeadSummary = useQuery({
    queryKey: ["finance-fee-head-summary", iid, range],
    queryFn: () => {
      const days = range === "7D" ? 7 : range === "30D" ? 30 : 90;
      const to = new Date().toISOString().slice(0, 10);
      const from = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
      return financeService.feeHeadSummary(iid, from, to);
    },
  });

  // Fetch income vs expense for net surplus trend
  const incomeExpense = useQuery({
    queryKey: ["finance-income-expense", iid, range],
    queryFn: () => {
      const days = range === "7D" ? 7 : range === "30D" ? 30 : 90;
      const to = new Date().toISOString().slice(0, 10);
      const from = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
      return financeService.incomeExpense(iid, from, to);
    },
  });

  // Fetch top overdue for action strip
  const topOverdue = useQuery({
    queryKey: ["finance-top-overdue", iid],
    queryFn: () => financeService.invoicesPaginated(iid, { status: "OVERDUE", limit: 5 }),
  });

  // Fetch pending approvals (concessions + refunds + cheques)
  const [concessions, refunds, receipts] = [
    useQuery({
      queryKey: ["finance-concessions-pending", iid],
      queryFn: () => financeService.concessionsList(iid, { status: "PENDING" }),
    }),
    useQuery({
      queryKey: ["finance-refunds-pending", iid],
      queryFn: () => financeService.refundsList(iid, { status: "PENDING" }),
    }),
    useQuery({
      queryKey: ["finance-receipts-pending", iid],
      queryFn: () => financeService.receipts(iid, { status: "PENDING_CLEARANCE" }),
    }),
  ];

  // --- KPI Computation ---
  const kpis: CanvasKpi[] = (() => {
    const data = myFinance.data;
    if (!data) return [];

    const clearance = data.clearance;
    const receiptsToday = data.receipts?.filter((r: any) => {
      if (!r.collected_at) return false;
      const today = new Date().toISOString().slice(0, 10);
      return r.collected_at?.slice(0, 10) === today;
    }) ?? [];

    const totalCollected = data.receipts?.reduce((sum: number, r: any) => sum + (r.total_amount ?? 0), 0) ?? 0;
    const totalBilled = data.invoices?.reduce((sum: number, i: any) => sum + (i.net_payable ?? 0), 0) ?? 0;
    const collectionRate = totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 1000) / 10 : 0;

    const pendingDues = clearance.total_due ?? 0;
    const overdueCount = data.invoices?.filter((i: any) => i.status === "OVERDUE").length ?? 0;

    const todayCollected = receiptsToday.reduce((sum: number, r: any) => sum + (r.total_amount ?? 0), 0);
    const todayCount = receiptsToday.length;

    // For net surplus, we'd need incomeExpense but it's per-date-range
    // Use a proxy: total collected - total expenses (we'll show MTD net surplus from incomeExpense if available)
    const netSurplus = incomeExpense.data?.net_surplus ?? (totalCollected - (incomeExpense.data?.expense ?? 0));
    const expensesMTD = incomeExpense.data?.expense ?? 0;

    return [
      {
        label: "Total Collected",
        value: formatCompact(totalCollected, { currency: "INR" }),
        delta: `${collectionRate}% of billed`,
        deltaDirection: "up" as const,
        deltaTone: "good" as const,
      },
      {
        label: "Pending Dues",
        value: formatInr(pendingDues),
        delta: `${overdueCount} overdue accounts`,
        deltaDirection: "down" as const,
        deltaTone: "bad" as const,
      },
      {
        label: "Today's Collection",
        value: formatInr(todayCollected),
        delta: `${todayCount} receipts`,
        deltaDirection: todayCount > 0 ? "up" : "down",
        deltaTone: "good" as const,
      },
      {
        label: "Net Surplus (MTD)",
        value: formatInr(netSurplus),
        delta: `Expenses: ${formatInr(expensesMTD)}`,
        deltaDirection: netSurplus >= 0 ? "up" : "down",
        deltaTone: netSurplus >= 0 ? "good" : "bad",
      },
    ];
  })();

  // --- Chart Data Preparation ---
  const collectionTrendData: SeriesPoint[] = myFinance.data?.invoices?.reduce((acc: SeriesPoint[], inv: any) => {
    // Simple monthly aggregation - in reality we'd use the trend endpoint
    const month = inv.due_date?.slice(0, 7) ?? "Unknown";
    const existing = acc.find(p => p.label === month);
    const amount = inv.paid_amount ?? 0;
    if (existing) existing.value += amount;
    else acc.push({ label: month, value: amount });
    return acc;
  }, [] as SeriesPoint[]) ?? [];

  const paymentModeData: SeriesPoint[] = myFinance.data?.receipts?.reduce((acc: SeriesPoint[], r: any) => {
    const mode = r.payment_mode ?? "UNKNOWN";
    const existing = acc.find(p => p.label === mode);
    const amount = r.total_amount ?? 0;
    if (existing) existing.value += amount;
    else acc.push({ label: mode, value: amount });
    return acc;
  }, [] as SeriesPoint[]) ?? [];

  // --- Action Strip Data ---
  const topOverdueRows: ActionStripItem[] = topOverdue.data?.map((inv, i) => ({
    id: i,
    primary: `${inv.student_member_id ? `M-${inv.student_member_id}` : "Student"} · ${inv.invoice_number}`,
    secondary: formatInr(inv.balance_due ?? 0),
    status: <StatusBadge status="overdue" label={inv.due_date} />,
    action: <a href={`/finance/collection?studentId=${inv.student_member_id}`} className="text-xs font-medium" style={{ color: "#ff751f" }}>Collect →</a>,
  })) ?? [];

  const pendingApprovals: ActionStripItem[] = [
    ...(concessions.data?.slice(0, 2).map((c, i) => ({
      id: `conc-${i}`,
      primary: `Concession: ${c.student_member_id} · ${formatInr(c.amount)}`,
      secondary: c.request_type,
      status: <StatusBadge status="pending" label="Pending" />,
      action: <Link to="/finance/scholarships" className="text-xs font-medium" style={{ color: "#ff751f" }}>Approve →</Link>,
    })) ?? []),
    ...(refunds.data?.slice(0, 2).map((r, i) => ({
      id: `ref-${i}`,
      primary: `Refund: M-${r.student_member_id} · ${formatInr(r.amount)}`,
      secondary: r.refund_type,
      status: <StatusBadge status="pending" label="Pending" />,
      action: <Link to="/finance/scholarships" className="text-xs font-medium" style={{ color: "#ff751f" }}>Review →</Link>,
    })) ?? []),
    ...(receipts.data?.slice(0, 1).map((r, i) => ({
      id: `chq-${i}`,
      primary: `Cheque: ${r.receipt_number} · ${formatInr(r.total_amount)}`,
      secondary: r.cheque?.bank ?? "Cheque",
      status: <StatusBadge status="pending" label="Clearance" />,
      action: <Link to="/finance/collection" className="text-xs font-medium" style={{ color: "#ff751f" }}>Clear →</Link>,
    })) ?? []),
  ].slice(0, 5);

  return (
    <div className="space-y-6 px-5 py-5">
      {/* Band 1: Header + 4 KPI Cards */}
      <CanvasHeader
        title="Finance Operations"
        subtitle="Real-time collection, dues, and institutional cash flow."
        range={range}
        onRangeChange={setRange}
        cta={{ label: "+ Collect Fee", to: `/finance/collection` }}
      />
      <KpiStrip items={kpis} loading={myFinance.isLoading} />

      {/* Band 2: Primary Analytics Grid — 2–3 aligned charts */}
      <AnalyticsGrid>
        {/* Row 1: Collection vs Pending (8-col) + Payment Mode Split (4-col) */}
        <ColSpan span={8}>
          <ChartTile
            title="Fee Collection vs. Pending Dues by Month"
            loading={myFinance.isLoading || collectionTrendData.length === 0}
            empty={collectionTrendData.length === 0}
            emptyMessage="No collection data for this period."
          >
            <ComparisonBarChart
              data={collectionTrendData.map(p => ({
                label: p.label,
                a: p.value,
                b: feeHeadSummary.data?.find(f => f.fee_head.includes(p.label))?.pending ?? 0,
              }))}
              keyA="a"
              keyB="b"
              labelA="Collected"
              labelB="Pending"
              colorA="#ff751f"
              colorB="#454c58"
            />
          </ChartTile>
        </ColSpan>

        <ColSpan span={4}>
          <ChartTile
            title="Payment Mode Split"
            loading={paymentModeData.length === 0}
            empty={paymentModeData.length === 0}
            emptyMessage="No payments in this period."
          >
            <DistributionDonutChart
              data={paymentModeData}
              colors={["#ff751f", "#454c58", "#3d8b5f", "#d99a2b", "#c0392b"]}
            />
          </ChartTile>
        </ColSpan>

        {/* Row 2: Monthly Income vs Expense Trend (optional, full width) */}
        {incomeExpense.data && (
          <ColSpan span={12}>
            <ChartTile
              title="Monthly Income vs. Institutional Expense (MTD)"
              loading={!incomeExpense.data}
              empty={!incomeExpense.data}
              emptyMessage="No income/expense data for this period."
            >
              <TrendAreaChart
                data={[{ label: "Income", value: incomeExpense.data.income }, { label: "Expense", value: incomeExpense.data.expense }] as any}
                dataKey="value"
                color="#ff751f"
                label="Net Surplus"
              />
            </ChartTile>
          </ColSpan>
        )}
      </AnalyticsGrid>

      {/* Band 3: Lightweight Action Strips */}
      <div className="grid gap-6 lg:grid-cols-2">
        <ActionStripCard
          title="Top Overdue Defaulters"
          viewAllTo="/finance/dues"
          viewAllLabel="View all →"
          items={topOverdueRows}
          emptyMessage="No overdue balances."
        />
        <ActionStripCard
          title="Pending Approvals & Unclear Cheques"
          viewAllTo="/finance/scholarships"
          viewAllLabel="View all →"
          items={pendingApprovals}
          emptyMessage="No pending approvals."
        />
      </div>
    </div>
  );
}