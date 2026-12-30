import { AXIS, GRID, LEGEND_STYLE, LINE, PALETTE } from "@/components/analytics/chartTheme";
import { CartesianGrid, ComposedChart, Legend, Line, Tooltip, XAxis, YAxis, Area } from "recharts";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import type { HostelDashboard } from "@/api/campus-hostel";
import type { ChartSize } from "@/components/analytics";


/** Roll-call attendance (left axis, %) against dinner plates cooked (right axis), day by day. */
export function AttendanceTrendChart({ trend, width, height }: { trend: HostelDashboard["trend"] } & ChartSize) {
  return (
    <ComposedChart width={width as number} height={height as number} data={trend as unknown[]} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
      <CartesianGrid {...GRID} />
      <XAxis dataKey="label" {...AXIS} interval="preserveStartEnd" />
      <YAxis yAxisId="pct" domain={[0, 100]} {...AXIS} width={40} tickFormatter={(v: number) => `${v}%`} />
      <YAxis yAxisId="plates" orientation="right" {...AXIS} width={36} allowDecimals={false} />
      <Tooltip content={<ChartTooltip />} />
      <Legend iconType="circle" iconSize={8} wrapperStyle={LEGEND_STYLE} />
      <Area yAxisId="plates" {...LINE} dataKey="dinner_plates" name="Dinner plates" stroke={PALETTE.navy} fill={PALETTE.navy} fillOpacity={0.08} />
      <Line yAxisId="pct" {...LINE} dataKey="roll_call_pct" name="Roll call present %" stroke={PALETTE.accent} connectNulls />
    </ComposedChart>
  );
}
