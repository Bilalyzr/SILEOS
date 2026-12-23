/** Money in and out per day or month, with active users on the right-hand axis. */
import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis, Tooltip } from "recharts";
import { ChartTile } from "@/components/analytics/DashboardCanvas";
import { ChartTooltip, formatCompact, formatINRCompact } from "@/components/analytics/ChartTooltip";
import type { SuperadminDashboard } from "@/types/governance";

export function TrendChart({ data, loading }: { data?: SuperadminDashboard; loading: boolean }) {
  const rows = data?.trend ?? [];
  const empty = !rows.some((r) => r.revenue || r.expense || r.activeUsers);
  return (
    <ChartTile title="Platform Activity & Revenue vs. Expense (bars: ₹, line: active users)" loading={loading} empty={empty} fixedHeight={240}
      emptyMessage="No payments, expenses or activity in this period.">
      <ComposedChart data={rows} margin={{ left: 0, right: 0 }}>
        <CartesianGrid vertical={false} stroke="#eef1f5" />
        <XAxis dataKey="label" axisLine={false} tickLine={false} fontSize={11} minTickGap={16} />
        <YAxis yAxisId="money" axisLine={false} tickLine={false} fontSize={11} tickFormatter={formatINRCompact} width={52} />
        <YAxis yAxisId="users" orientation="right" axisLine={false} tickLine={false} fontSize={11} tickFormatter={formatCompact} width={32} allowDecimals={false} />
        <Tooltip content={<ChartTooltip formatter={formatCompact} />} />
        <Bar yAxisId="money" dataKey="revenue" name="Revenue ₹" fill="#EA580C" radius={[4, 4, 0, 0]} />
        <Bar yAxisId="money" dataKey="expense" name="Expense ₹" fill="#1E2A4A" radius={[4, 4, 0, 0]} />
        <Line yAxisId="users" dataKey="activeUsers" name="Active users" stroke="#059669" strokeWidth={2} dot={false} />
      </ComposedChart>
    </ChartTile>
  );
}
