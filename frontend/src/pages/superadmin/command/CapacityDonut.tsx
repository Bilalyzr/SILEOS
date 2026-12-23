/** Seats in use, with the share in the middle. Storage and SMS are not metered, so they are not drawn. */
import { Cell, Legend, Pie, PieChart, Tooltip } from "recharts";
import { ChartTile } from "@/components/analytics/DashboardCanvas";
import { ChartTooltip, formatCompact } from "@/components/analytics/ChartTooltip";
import type { SuperadminDashboard } from "@/types/governance";
import { percent } from "./format";

const COLORS = ["#EA580C", "#1E2A4A", "#E4E7EC"];

export function CapacityDonut({ data, loading }: { data?: SuperadminDashboard; loading: boolean }) {
  const slices = data?.capacity.slices ?? [];
  return (
    <ChartTile title={`Plan Quota & Campus Capacity · ${percent(data?.capacity.seatPct)} of seats`} loading={loading}
      empty={!slices.some((s) => s.value)} fixedHeight={240} emptyMessage="No seats or members yet.">
      <PieChart>
        <Pie data={slices} dataKey="value" nameKey="label" innerRadius={66} outerRadius={84} paddingAngle={1} cy="45%">
          {slices.map((s, i) => <Cell key={s.label} fill={COLORS[i % COLORS.length]} />)}
        </Pie>
        <text x="50%" y="45%" textAnchor="middle" dominantBaseline="middle" fontSize={24} fontWeight={600} fill="#1E2A4A">{percent(data?.capacity.seatPct)}</text>
        <Tooltip content={<ChartTooltip formatter={formatCompact} />} />
        <Legend verticalAlign="bottom" iconType="circle" wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    </ChartTile>
  );
}
