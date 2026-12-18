import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import type { ChartSize } from "@/components/analytics";

const TICK = { fontSize: 12, fill: "#64748b" };

/** Attendance % per subject. dataKey names match `attendanceBars()` output. */
export function AttendanceBars({ data, width, height }: { data: { label: string; percentage: number }[] } & ChartSize) {
  return (
    <BarChart width={width as number} height={height as number} data={data as unknown[]} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
      <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#454c58" strokeOpacity={0.15} />
      <XAxis dataKey="label" axisLine={false} tickLine={false} tick={TICK} interval={0} />
      <YAxis axisLine={false} tickLine={false} tick={TICK} width={36} domain={[0, 100]} tickFormatter={(v: number) => `${v}%`} />
      <Tooltip content={<ChartTooltip />} cursor={{ fill: "#454c5810" }} />
      <Bar dataKey="percentage" name="Attendance %" fill="#ff751f" radius={[6, 6, 0, 0]} maxBarSize={40} />
    </BarChart>
  );
}
