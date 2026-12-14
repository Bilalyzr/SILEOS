import { Cell, Legend, Pie, PieChart, Tooltip } from "recharts";
import { ChartTooltip } from "@/components/analytics/ChartTooltip";
import type { HostelDashboard } from "@/api/campus-hostel";
import { BED_COLORS } from "../dashboard-helpers";

/** All beds by status as a thin donut. The occupancy percentage sits in the middle. */
export function BedStatusDonut({ occupancy }: { occupancy: HostelDashboard["occupancy"] }) {
  const slices = [
    { label: "Occupied", value: occupancy.occupied, color: BED_COLORS.occupied },
    { label: "Available", value: occupancy.available, color: BED_COLORS.available },
    { label: "Maintenance", value: occupancy.maintenance, color: BED_COLORS.maintenance },
    ...(occupancy.reserved > 0 ? [{ label: "Reserved", value: occupancy.reserved, color: BED_COLORS.reserved }] : []),
  ];
  return (
    <PieChart>
      <Tooltip content={<ChartTooltip />} />
      <Pie data={slices as unknown[]} dataKey="value" nameKey="label" innerRadius="72%" outerRadius="90%" paddingAngle={2} cornerRadius={4} stroke="none" label={false}>
        {slices.map((s) => <Cell key={s.label} fill={s.color} />)}
      </Pie>
      <text x="50%" y="46%" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 26, fontWeight: 650, fill: "#111827", fontVariantNumeric: "tabular-nums" }}>
        {occupancy.pct === null ? "—" : `${Math.round(occupancy.pct)}%`}
      </text>
      <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: 11 }} formatter={(value: string) => `${value} ${slices.find((s) => s.label === value)?.value ?? 0}`} />
    </PieChart>
  );
}
