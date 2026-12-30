import { AXIS, CURSOR, GRID, LEGEND_STYLE } from "@/components/analytics/chartTheme";
import { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import type { HostelDashboard } from "@/api/campus-hostel";
import { BED_COLORS } from "../dashboard-helpers";
import type { ChartSize } from "@/components/analytics";


/** Beds per block, stacked: occupied, available, under maintenance. */
export function BlockBedsChart({ blocks, width, height }: { blocks: HostelDashboard["blocks"] } & ChartSize) {
  return (
    <BarChart width={width as number} height={height as number} data={blocks as unknown[]} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
      <CartesianGrid {...GRID} />
      <XAxis dataKey="name" {...AXIS} />
      <YAxis {...AXIS} width={36} allowDecimals={false} />
      <Tooltip content={<ChartTooltip />} cursor={CURSOR} />
      <Legend iconType="circle" iconSize={8} wrapperStyle={LEGEND_STYLE} />
      <Bar dataKey="occupied" name="Occupied" stackId="beds" fill={BED_COLORS.occupied} maxBarSize={38} />
      <Bar dataKey="available" name="Available" stackId="beds" fill={BED_COLORS.available} maxBarSize={38} />
      <Bar dataKey="maintenance" name="Maintenance" stackId="beds" fill={BED_COLORS.maintenance} radius={[6, 6, 0, 0]} maxBarSize={38} />
    </BarChart>
  );
}
