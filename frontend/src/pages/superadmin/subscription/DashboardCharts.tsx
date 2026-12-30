/** Band 2: how much of each quota is used, and what has been invoiced. */
import { AXIS, BAR, GRID, LINE, PALETTE } from "@/components/analytics/chartTheme";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import { AnalyticsGrid, ChartTile, ColSpan } from "@/components/analytics/DashboardCanvas";
import type { SubscriptionDashboardData } from "@/types/subscription";

export const quotaRows = (d: SubscriptionDashboardData) => {
  const { limits, seats } = d.subscription;
  return [
    { name: "Students", used: seats.students.used, limit: limits.maxStudents },
    { name: "Staff", used: seats.staff.used, limit: limits.maxStaff },
    { name: "Storage GB", used: d.usage.storageUsedGb, limit: limits.maxStorageGb },
    { name: "SMS", used: d.usage.smsUsedThisMonth, limit: limits.maxMonthlySms },
  ].map((r) => ({ ...r, pct: r.limit ? Math.round((r.used * 100) / r.limit) : 0 }));
};

export function DashboardCharts({ data }: { data: SubscriptionDashboardData }) {
  const trend = data.billingTrend.map((i) => ({ period: i.periodStart.slice(0, 7), amount: i.amount }));
  return (
    <>
      <AnalyticsGrid>
        <ColSpan span={6}>
          <ChartTile title="Quota consumption (% of limit)" fixedHeight={240}>
            <BarChart data={quotaRows(data)}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="name" {...AXIS} />
              <YAxis {...AXIS} domain={[0, 100]} allowDataOverflow />
              <Tooltip formatter={(_v, _n, item) => [`${item.payload.used} of ${item.payload.limit ?? "no limit"}`, "Used"]} />
              <Bar dataKey="pct" fill={PALETTE.accent} {...BAR} />
            </BarChart>
          </ChartTile>
        </ColSpan>
        <ColSpan span={6}>
          <ChartTile title="Billing trend (₹ invoiced per period)" fixedHeight={240} empty={!trend.length} emptyMessage="No invoices raised yet.">
            <AreaChart data={trend}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="period" {...AXIS} />
              <YAxis {...AXIS} />
              <Tooltip content={<ChartTooltip />} />
              <Area {...LINE} dataKey="amount" name="₹" stroke={PALETTE.accent} fill={PALETTE.accent} fillOpacity={0.1} />
            </AreaChart>
          </ChartTile>
        </ColSpan>
      </AnalyticsGrid>
      <p className="text-xs text-slate-500">Storage and SMS are not metered yet, so they show as zero used.</p>
    </>
  );
}
