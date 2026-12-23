/** Audit and security events per module in the period. */
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTile } from "@/components/analytics/DashboardCanvas";
import { ChartTooltip, formatCompact } from "@/components/analytics/ChartTooltip";
import type { SuperadminDashboard } from "@/types/governance";

export function ModuleVolume({ data, loading }: { data?: SuperadminDashboard; loading: boolean }) {
  const rows = data?.moduleActivity ?? [];
  return (
    <ChartTile title="Audit & Security Event Volume by Module" loading={loading} empty={!rows.some((r) => r.events)} fixedHeight={240}
      emptyMessage="No audited events in this period.">
      <BarChart data={rows}>
        <CartesianGrid vertical={false} stroke="#eef1f5" />
        <XAxis dataKey="module" axisLine={false} tickLine={false} fontSize={11} />
        <YAxis axisLine={false} tickLine={false} fontSize={11} width={32} allowDecimals={false} />
        <Tooltip content={<ChartTooltip formatter={formatCompact} />} cursor={{ fill: "#f4f6f9" }} />
        <Bar dataKey="events" name="Events" fill="#1E2A4A" radius={[4, 4, 0, 0]} maxBarSize={48} />
      </BarChart>
    </ChartTile>
  );
}
