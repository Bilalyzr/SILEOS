/** Course-wise attendance: rounded bars against the dashed target line. Rendered inside ChartTile (fixedHeight 240). */
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import type { CourseAttendance } from "./dashboard-types";

export const ORANGE = "#EA580C";
export const ROSE = "#e11d48";

export function AttendanceChart({ data, target }: { data: CourseAttendance[]; target: number }) {
  return (
    <BarChart data={data} margin={{ top: 12, right: 12, left: -8, bottom: 0 }}>
      <CartesianGrid vertical={false} stroke="#e4e7ec" strokeDasharray="3 3" />
      <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} interval={0} tickFormatter={(v: string) => (v.length > 14 ? `${v.slice(0, 13)}…` : v)} />
      <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} tickFormatter={(v: number) => `${v}%`} />
      <Tooltip cursor={{ fill: "#f1f5f9" }} content={<ChartTooltip formatter={(v) => `${v}%`} />} />
      <ReferenceLine y={target} stroke="#0f172a" strokeDasharray="5 4" label={{ value: `${target}% target`, position: "insideTopRight", fontSize: 10, fill: "#475569" }} />
      <Bar dataKey="percent" name="Attendance" radius={[6, 6, 0, 0]} maxBarSize={44}>
        {data.map((row) => <Cell key={row.label} fill={row.percent >= target ? ORANGE : ROSE} />)}
      </Bar>
    </BarChart>
  );
}
