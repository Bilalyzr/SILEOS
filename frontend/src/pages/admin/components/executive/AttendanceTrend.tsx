import { Area, AreaChart, CartesianGrid, ReferenceLine, Tooltip, XAxis, YAxis } from "recharts";
import { CHART_COLORS } from "@/components/analytics";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import type { ChartPoint } from "@/types/campus-admin";
import { percent } from "./format";

const TICK = { fontSize: 12, fill: "#64748b" };

/** Campus attendance per day with the policy threshold drawn as a reference line. */
export function AttendanceTrend({ data, floor }: { data: readonly ChartPoint[]; floor: number }) {
  return (
    <AreaChart data={data as ChartPoint[]} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
      <defs>
        <linearGradient id="exec-attendance" x1="0" y1="0" x2="0" y2="1">
          <stop offset="5%" stopColor={CHART_COLORS.accent} stopOpacity={0.22} />
          <stop offset="95%" stopColor={CHART_COLORS.accent} stopOpacity={0} />
        </linearGradient>
      </defs>
      <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#454c58" strokeOpacity={0.15} />
      <XAxis dataKey="label" axisLine={false} tickLine={false} tick={TICK} minTickGap={24} />
      <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={TICK} tickFormatter={(v: number) => percent(v, 0)} width={44} />
      <Tooltip content={<ChartTooltip />} />
      <ReferenceLine y={floor} stroke={CHART_COLORS.red} strokeDasharray="4 4" label={{ value: `${floor}% minimum`, position: "insideBottomRight", fontSize: 11, fill: CHART_COLORS.red }} />
      <Area type="monotone" dataKey="value" name="Attendance %" stroke={CHART_COLORS.accent} strokeWidth={2} fill="url(#exec-attendance)" dot={false} activeDot={{ r: 5 }} />
    </AreaChart>
  );
}

export const hasAttendance = (data: readonly ChartPoint[] | undefined) => !!data && data.some((p) => p.value > 0);
