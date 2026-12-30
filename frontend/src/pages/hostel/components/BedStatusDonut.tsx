import { Cell, Label, Legend, Pie, PieChart, Tooltip } from "recharts";
import { DONUT, LEGEND_STYLE, PALETTE } from "@/components/analytics/chartTheme";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import type { HostelDashboard } from "@/api/campus-hostel";
import { BED_COLORS } from "../dashboard-helpers";
import type { ChartSize } from "@/components/analytics";

/** All beds by status as a thin donut. The occupancy percentage sits in the middle. */
export function BedStatusDonut({ occupancy, width, height }: { occupancy: HostelDashboard["occupancy"] } & ChartSize) {
  const slices = [
    { label: "Occupied", value: occupancy.occupied, color: BED_COLORS.occupied },
    { label: "Available", value: occupancy.available, color: BED_COLORS.available },
    { label: "Maintenance", value: occupancy.maintenance, color: BED_COLORS.maintenance },
    ...(occupancy.reserved > 0 ? [{ label: "Reserved", value: occupancy.reserved, color: BED_COLORS.reserved }] : []),
  ];
  return (
    <PieChart width={width as number} height={height as number}>
      <Tooltip content={<ChartTooltip />} />
      <Pie data={slices as unknown[]} dataKey="value" nameKey="label" {...DONUT} paddingAngle={slices.filter((s) => s.value > 0).length > 1 ? 3 : 0} label={false}>
        {slices.map((s) => <Cell key={s.label} fill={s.color} />)}
        <Label value={occupancy.pct === null ? "—" : `${Math.round(occupancy.pct)}%`} position="center" style={{ fontSize: 26, fontWeight: 700, fill: PALETTE.navy }} />
      </Pie>
      <Legend verticalAlign="bottom" height={36} iconType="circle" iconSize={8} wrapperStyle={LEGEND_STYLE} formatter={(value: string) => `${value} ${slices.find((s) => s.label === value)?.value ?? 0}`} />
    </PieChart>
  );
}
