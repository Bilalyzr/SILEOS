import { CartesianGrid, ComposedChart, Legend, Line, Tooltip, XAxis, YAxis, Area } from "recharts";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import type { HostelDashboard } from "@/api/campus-hostel";
import type { ChartSize } from "@/components/analytics";

const TICK = { fontSize: 12, fill: "#64748b" };

/** Roll-call attendance (left axis, %) against dinner plates cooked (right axis), day by day. */
export function AttendanceTrendChart({ trend, width, height }: { trend: HostelDashboard["trend"] } & ChartSize) {
  return (
    <ComposedChart width={width as number} height={height as number} data={trend as unknown[]} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
      <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#454c58" strokeOpacity={0.15} />
      <XAxis dataKey="label" axisLine={false} tickLine={false} tick={TICK} interval="preserveStartEnd" />
      <YAxis yAxisId="pct" domain={[0, 100]} axisLine={false} tickLine={false} tick={TICK} width={40} tickFormatter={(v: number) => `${v}%`} />
      <YAxis yAxisId="plates" orientation="right" axisLine={false} tickLine={false} tick={TICK} width={36} allowDecimals={false} />
      <Tooltip content={<ChartTooltip />} />
      <Legend wrapperStyle={{ fontSize: 11 }} />
      <Area yAxisId="plates" type="monotone" dataKey="dinner_plates" name="Dinner plates" stroke="#454c58" strokeWidth={2} fill="#454c58" fillOpacity={0.08} dot={false} />
      <Line yAxisId="pct" type="monotone" dataKey="roll_call_pct" name="Roll call present %" stroke="#3d8b5f" strokeWidth={2} dot={false} connectNulls activeDot={{ r: 5 }} />
    </ComposedChart>
  );
}
