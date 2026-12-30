import type { ChartSize } from "@/components/analytics";
import { AXIS, BAR, CURSOR, GRID, LEGEND_STYLE, LINE } from "@/components/analytics/chartTheme";
import { Bar, CartesianGrid, ComposedChart, Legend, Line, Tooltip, XAxis, YAxis } from "recharts";
import { CHART_COLORS } from "@/components/analytics";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import type { DashboardOverview } from "@/types/campus-admin";
import { count, rupees } from "./format";


/** Fees collected (bars, rupees, left axis) against applications received (line, count, right axis), by month. */
export function FeesAdmissionsChart({ data, width, height }: { data: DashboardOverview["monthly"] } & ChartSize) {
  return (
    <ComposedChart width={width as number} height={height as number} data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
      <CartesianGrid {...GRID} />
      <XAxis dataKey="label" {...AXIS} />
      <YAxis yAxisId="fees" {...AXIS} tickFormatter={rupees} width={56} />
      <YAxis yAxisId="apps" orientation="right" {...AXIS} allowDecimals={false} tickFormatter={count} width={32} />
      <Tooltip content={<ChartTooltip />} cursor={CURSOR} />
      <Legend iconType="circle" iconSize={8} wrapperStyle={LEGEND_STYLE} />
      <Bar yAxisId="fees" dataKey="collected" name="Fees collected" fill={CHART_COLORS.accent} {...BAR} />
      <Line yAxisId="apps" dataKey="admissions" name="Applications" {...LINE} stroke={CHART_COLORS.navy} />
    </ComposedChart>
  );
}

export const hasMonthly = (data: DashboardOverview["monthly"] | undefined) => !!data && data.some((m) => m.collected > 0 || m.admissions > 0);
