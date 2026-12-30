/** Course-wise attendance: rounded bars against the dashed target line. Rendered inside ChartTile (fixedHeight 240). */
import type { ChartSize } from "@/components/analytics";
import { AXIS, BAR, CURSOR, GRID, PALETTE } from "@/components/analytics/chartTheme";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import type { CourseAttendance } from "./dashboard-types";

export const ORANGE = PALETTE.accent;
export const ROSE = PALETTE.rose;

export function AttendanceChart({ data, target, width, height }: { data: CourseAttendance[]; target: number } & ChartSize) {
  return (
    <BarChart width={width as number} height={height as number} data={data} margin={{ top: 12, right: 12, left: -8, bottom: 0 }}>
      <CartesianGrid {...GRID} />
      <XAxis dataKey="label" {...AXIS} interval={0} tickFormatter={(v: string) => (v.length > 14 ? `${v.slice(0, 13)}…` : v)} />
      <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} {...AXIS} tickFormatter={(v: number) => `${v}%`} />
      <Tooltip cursor={CURSOR} content={<ChartTooltip formatter={(v) => `${v}%`} />} />
      <ReferenceLine y={target} stroke={PALETTE.navy} strokeDasharray="5 4" label={{ value: `${target}% target`, position: "insideTopRight", fontSize: 10, fill: "#475569" }} />
      <Bar dataKey="percent" name="Attendance" {...BAR}>
        {data.map((row) => <Cell key={row.label} fill={row.percent >= target ? ORANGE : ROSE} />)}
      </Bar>
    </BarChart>
  );
}
