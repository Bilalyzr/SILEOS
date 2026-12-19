/** Assessment score distribution: students per grade band, semantic colours from strong to weak. */
import { Bar, BarChart, CartesianGrid, Cell, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import type { ScoreBand } from "./dashboard-types";

const BAND_COLOURS: Record<string, string> = { "90+": "#059669", "75–89": "#34d399", "60–74": "#f59e0b", "40–59": "#f97316", "<40": "#e11d48" };

export function ScoreChart({ data }: { data: ScoreBand[] }) {
  return (
    <BarChart data={data} margin={{ top: 12, right: 12, left: -16, bottom: 0 }}>
      <CartesianGrid vertical={false} stroke="#e4e7ec" strokeDasharray="3 3" />
      <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
      <Tooltip cursor={{ fill: "#f1f5f9" }} content={<ChartTooltip formatter={(v) => `${v} students`} />} />
      <Bar dataKey="count" name="Students" radius={[6, 6, 0, 0]} maxBarSize={44}>
        {data.map((row) => <Cell key={row.label} fill={BAND_COLOURS[row.label] ?? "#EA580C"} />)}
      </Bar>
    </BarChart>
  );
}
