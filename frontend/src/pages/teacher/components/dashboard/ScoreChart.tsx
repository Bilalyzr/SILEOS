/** Assessment score distribution: students per grade band, semantic colours from strong to weak. */
import type { ChartSize } from "@/components/analytics";
import { AXIS, BAR, CURSOR, GRID, PALETTE } from "@/components/analytics/chartTheme";
import { Bar, BarChart, CartesianGrid, Cell, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import type { ScoreBand } from "./dashboard-types";

const BAND_COLOURS: Record<string, string> = { "90+": PALETTE.emerald, "75–89": PALETTE.sky, "60–74": PALETTE.amber, "40–59": PALETTE.accent, "<40": PALETTE.rose };

export function ScoreChart({ data, width, height }: { data: ScoreBand[] } & ChartSize) {
  return (
    <BarChart width={width as number} height={height as number} data={data} margin={{ top: 12, right: 12, left: -16, bottom: 0 }}>
      <CartesianGrid {...GRID} />
      <XAxis dataKey="label" {...AXIS} />
      <YAxis allowDecimals={false} {...AXIS} />
      <Tooltip cursor={CURSOR} content={<ChartTooltip formatter={(v) => `${v} students`} />} />
      <Bar dataKey="count" name="Students" {...BAR}>
        {data.map((row) => <Cell key={row.label} fill={BAND_COLOURS[row.label] ?? PALETTE.accent} />)}
      </Bar>
    </BarChart>
  );
}
