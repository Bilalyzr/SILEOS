/** Band 2: how much of each quota is used, and what has been invoiced. */
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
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
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" fontSize={12} />
              <YAxis fontSize={12} domain={[0, 100]} allowDataOverflow />
              <Tooltip formatter={(_v, _n, item) => [`${item.payload.used} of ${item.payload.limit ?? "no limit"}`, "Used"]} />
              <Bar dataKey="pct" fill="#C2410C" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ChartTile>
        </ColSpan>
        <ColSpan span={6}>
          <ChartTile title="Billing trend (₹ invoiced per period)" fixedHeight={240} empty={!trend.length} emptyMessage="No invoices raised yet.">
            <AreaChart data={trend}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="period" fontSize={12} />
              <YAxis fontSize={12} />
              <Tooltip />
              <Area dataKey="amount" name="₹" stroke="#1E2A4A" fill="#1E2A4A22" />
            </AreaChart>
          </ChartTile>
        </ColSpan>
      </AnalyticsGrid>
      <p className="text-xs text-ink-500">Storage and SMS are not metered yet, so they show as zero used.</p>
    </>
  );
}
