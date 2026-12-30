import { AXIS, GRID, LINE, PALETTE } from "@/components/analytics/chartTheme";
import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import type { ChartSize } from "@/components/analytics";


/** Term-over-term result trend. dataKey names match `termTrend()` output. */
export function ProgressTrend({ data, width, height }: { data: { label: string; value: number }[] } & ChartSize) {
  return (
    <AreaChart width={width as number} height={height as number} data={data as unknown[]} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
      <defs>
        <linearGradient id="student-trend" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={PALETTE.accent} stopOpacity={0.14} />
          <stop offset="100%" stopColor={PALETTE.accent} stopOpacity={0} />
        </linearGradient>
      </defs>
      <CartesianGrid {...GRID} />
      <XAxis dataKey="label" {...AXIS} />
      <YAxis {...AXIS} width={36} />
      <Tooltip content={<ChartTooltip />} />
      <Area {...LINE} dataKey="value" name="Result" stroke={PALETTE.accent} fill="url(#student-trend)" />
    </AreaChart>
  );
}
