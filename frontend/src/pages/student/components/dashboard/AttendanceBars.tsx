import { AXIS, BAR, CURSOR, GRID, PALETTE } from "@/components/analytics/chartTheme";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import type { ChartSize } from "@/components/analytics";


/** Attendance % per subject. dataKey names match `attendanceBars()` output. */
export function AttendanceBars({ data, width, height }: { data: { label: string; percentage: number }[] } & ChartSize) {
  return (
    <BarChart width={width as number} height={height as number} data={data as unknown[]} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
      <CartesianGrid {...GRID} />
      <XAxis dataKey="label" {...AXIS} interval={0} />
      <YAxis {...AXIS} width={36} domain={[0, 100]} tickFormatter={(v: number) => `${v}%`} />
      <Tooltip content={<ChartTooltip />} cursor={CURSOR} />
      <Bar dataKey="percentage" name="Attendance %" fill={PALETTE.accent} {...BAR} />
    </BarChart>
  );
}
