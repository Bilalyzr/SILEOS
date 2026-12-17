import { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import type { HostelDashboard } from "@/api/campus-hostel";
import { BED_COLORS } from "../dashboard-helpers";
import type { ChartSize } from "@/components/analytics";

const TICK = { fontSize: 12, fill: "#64748b" };

/** Beds per block, stacked: occupied, available, under maintenance. */
export function BlockBedsChart({ blocks, width, height }: { blocks: HostelDashboard["blocks"] } & ChartSize) {
  return (
    <BarChart width={width as number} height={height as number} data={blocks as unknown[]} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
      <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#454c58" strokeOpacity={0.15} />
      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={TICK} />
      <YAxis axisLine={false} tickLine={false} tick={TICK} width={36} allowDecimals={false} />
      <Tooltip content={<ChartTooltip />} cursor={{ fill: "#454c5810" }} />
      <Legend wrapperStyle={{ fontSize: 11 }} />
      <Bar dataKey="occupied" name="Occupied" stackId="beds" fill={BED_COLORS.occupied} maxBarSize={44} />
      <Bar dataKey="available" name="Available" stackId="beds" fill={BED_COLORS.available} maxBarSize={44} />
      <Bar dataKey="maintenance" name="Maintenance" stackId="beds" fill={BED_COLORS.maintenance} radius={[6, 6, 0, 0]} maxBarSize={44} />
    </BarChart>
  );
}
