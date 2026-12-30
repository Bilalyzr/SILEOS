import type { ChartSize } from "@/components/analytics";
import { AXIS, GRID, LINE } from "@/components/analytics/chartTheme";
import { Area, AreaChart, CartesianGrid, ReferenceLine, Tooltip, XAxis, YAxis } from "recharts";
import { CHART_COLORS } from "@/components/analytics";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import type { ChartPoint } from "@/types/campus-admin";
import { percent } from "./format";


/** Campus attendance per day with the policy threshold drawn as a reference line. */
export function AttendanceTrend({ data, floor, width, height }: { data: readonly ChartPoint[]; floor: number } & ChartSize) {
  return (
    <AreaChart width={width as number} height={height as number} data={data as ChartPoint[]} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
      <defs>
        <linearGradient id="exec-attendance" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={CHART_COLORS.accent} stopOpacity={0.14} />
          <stop offset="100%" stopColor={CHART_COLORS.accent} stopOpacity={0} />
        </linearGradient>
      </defs>
      <CartesianGrid {...GRID} />
      <XAxis dataKey="label" {...AXIS} minTickGap={24} />
      <YAxis domain={[0, 100]} {...AXIS} tickFormatter={(v: number) => percent(v, 0)} width={44} />
      <Tooltip content={<ChartTooltip />} />
      <ReferenceLine y={floor} stroke={CHART_COLORS.red} strokeDasharray="4 4" label={{ value: `${floor}% minimum`, position: "insideBottomRight", fontSize: 11, fill: CHART_COLORS.red }} />
      <Area {...LINE} dataKey="value" name="Attendance %" stroke={CHART_COLORS.accent} fill="url(#exec-attendance)" />
    </AreaChart>
  );
}

export const hasAttendance = (data: readonly ChartPoint[] | undefined) => !!data && data.some((p) => p.value > 0);
