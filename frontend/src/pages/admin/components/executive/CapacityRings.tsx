import type { ChartSize } from "@/components/analytics";
import { Legend, PolarAngleAxis, RadialBar, RadialBarChart, Tooltip } from "recharts";
import { CHART_COLORS } from "@/components/analytics";
import type { CapacitySlice } from "@/types/campus-admin";
import { count, percent } from "./format";

const COLOR: Record<CapacitySlice["key"], string> = { academic: CHART_COLORS.accent, hostel: CHART_COLORS.navy, transport: CHART_COLORS.green };

/** Utilization of academic seats, hostel beds and transport seats as thin concentric rings, with the average in the middle. */
export function CapacityRings({ slices, width, height }: { slices: readonly CapacitySlice[] } & ChartSize) {
  const data = slices.map((s) => ({ ...s, name: s.label, value: Math.min(100, s.pct), fill: COLOR[s.key] }));
  const live = slices.filter((s) => s.total > 0);
  const headline = live.length ? live.reduce((sum, s) => sum + s.pct, 0) / live.length : 0;
  return (
    <RadialBarChart width={width as number} height={height as number} data={data} innerRadius="45%" outerRadius="95%" startAngle={90} endAngle={-270} barSize={9} margin={{ top: 0, right: 0, bottom: 24, left: 0 }}>
      <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
      <RadialBar dataKey="value" background={{ fill: "#F1F5F9" }} cornerRadius={6} />
      <Tooltip formatter={(_v, _n, item) => { const s = item.payload as CapacitySlice; return [`${count(s.used)} of ${count(s.total)} (${percent(s.pct)})`, s.label]; }} />
      <text x="50%" y="46%" textAnchor="middle" dominantBaseline="central" data-testid="capacity-headline" style={{ fontSize: 24, fontWeight: 650, fill: "#0F172A", fontVariantNumeric: "tabular-nums" }}>{percent(headline, 0)}</text>
      <Legend verticalAlign="bottom" height={28} iconType="circle" wrapperStyle={{ fontSize: 12 }} formatter={(value: string) => `${value} ${percent(slices.find((s) => s.label === value)?.pct ?? 0, 0)}`} />
    </RadialBarChart>
  );
}

export const hasCapacity = (slices: readonly CapacitySlice[] | undefined) => !!slices && slices.some((s) => s.total > 0);
