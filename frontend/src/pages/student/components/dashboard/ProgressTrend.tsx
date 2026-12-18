import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import type { ChartSize } from "@/components/analytics";

const TICK = { fontSize: 12, fill: "#64748b" };

/** Term-over-term result trend. dataKey names match `termTrend()` output. */
export function ProgressTrend({ data, width, height }: { data: { label: string; value: number }[] } & ChartSize) {
  return (
    <AreaChart width={width as number} height={height as number} data={data as unknown[]} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
      <defs>
        <linearGradient id="student-trend" x1="0" y1="0" x2="0" y2="1">
          <stop offset="5%" stopColor="#ff751f" stopOpacity={0.2} />
          <stop offset="95%" stopColor="#ff751f" stopOpacity={0} />
        </linearGradient>
      </defs>
      <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#454c58" strokeOpacity={0.15} />
      <XAxis dataKey="label" axisLine={false} tickLine={false} tick={TICK} />
      <YAxis axisLine={false} tickLine={false} tick={TICK} width={36} />
      <Tooltip content={<ChartTooltip />} />
      <Area type="monotone" dataKey="value" name="Result" stroke="#ff751f" strokeWidth={2} fill="url(#student-trend)" />
    </AreaChart>
  );
}
