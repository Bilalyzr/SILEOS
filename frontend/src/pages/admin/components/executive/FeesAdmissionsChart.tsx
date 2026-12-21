import { Bar, CartesianGrid, ComposedChart, Legend, Line, Tooltip, XAxis, YAxis } from "recharts";
import { CHART_COLORS } from "@/components/analytics";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import type { DashboardOverview } from "@/types/campus-admin";
import { count, rupees } from "./format";

const TICK = { fontSize: 12, fill: "#64748b" };

/** Fees collected (bars, rupees, left axis) against applications received (line, count, right axis), by month. */
export function FeesAdmissionsChart({ data }: { data: DashboardOverview["monthly"] }) {
  return (
    <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
      <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#454c58" strokeOpacity={0.15} />
      <XAxis dataKey="label" axisLine={false} tickLine={false} tick={TICK} />
      <YAxis yAxisId="fees" axisLine={false} tickLine={false} tick={TICK} tickFormatter={rupees} width={56} />
      <YAxis yAxisId="apps" orientation="right" axisLine={false} tickLine={false} tick={TICK} allowDecimals={false} tickFormatter={count} width={32} />
      <Tooltip content={<ChartTooltip />} cursor={{ fill: "#454c5810" }} />
      <Legend wrapperStyle={{ fontSize: 11 }} />
      <Bar yAxisId="fees" dataKey="collected" name="Fees collected" fill={CHART_COLORS.accent} radius={[6, 6, 0, 0]} maxBarSize={34} />
      <Line yAxisId="apps" dataKey="admissions" name="Applications" type="monotone" stroke={CHART_COLORS.navy} strokeWidth={2} dot={{ r: 3 }} />
    </ComposedChart>
  );
}

export const hasMonthly = (data: DashboardOverview["monthly"] | undefined) => !!data && data.some((m) => m.collected > 0 || m.admissions > 0);
