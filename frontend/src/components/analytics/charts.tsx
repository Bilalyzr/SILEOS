import * as React from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Label, Legend, Pie, PieChart, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip, tickFormatterFor, formatCompact } from "./ChartTooltip";
import { AXIS, BAR, CURSOR, DONUT, GRID, LEGEND_STYLE, LINE, PALETTE, SERIES } from "./chartTheme";

const INR = tickFormatterFor("inr");
const COMPACT = tickFormatterFor("compact");

/** Named colours, kept for callers that pick a semantic series. */
export const CHART_COLORS = {
  accent: PALETTE.accent,
  accentSoft: "#FDBA74",
  navy: PALETTE.navy,
  slate: PALETTE.slate,
  green: PALETTE.emerald,
  amber: PALETTE.amber,
  red: PALETTE.rose,
  series: [...SERIES],
};

// ---------------------------------------------------------------------------
// Charts (visual discipline: no axis lines, subtle dashed horizontal grid,
// 12px muted compact ticks, monotone curves, soft bars, thin donuts)
// ---------------------------------------------------------------------------

function CleanAxes({ unit }: { unit?: "inr" | "compact" | "percent" | undefined }) {
  const fmt = unit === "inr" ? INR : unit === "percent" ? tickFormatterFor("percent") : COMPACT;
  return (
    <>
      <CartesianGrid {...GRID} />
      <XAxis dataKey="label" {...AXIS} />
      <YAxis {...AXIS} tickFormatter={(v: number) => fmt(v)} width={48} />
      <Tooltip content={<ChartTooltip />} cursor={CURSOR} />
    </>
  );
}

/** ResponsiveContainer clones its child with the measured size; every chart
 *  wrapper must forward it to the recharts chart or the chart has no size and
 *  renders nothing. */
export interface ChartSize {
  width?: number | string;
  height?: number | string;
}

export interface SeriesPoint {
  label: string;
  value: number;
}

/** Time-series area chart. */
export const TrendAreaChart = React.memo(function TrendAreaChart({
  data,
  dataKey = "value",
  color = CHART_COLORS.accent,
  label = "Value",
  width,
  height,
}: {
  data: readonly SeriesPoint[];
  dataKey?: string;
  color?: string;
  label?: string;
} & ChartSize) {
  // useId, not the label: a label such as "Spend (₹)" breaks the url(#…) reference and paints the area black.
  const gradient = `area-${React.useId().replace(/:/g, "")}`;
  return (
    <AreaChart width={width as number} height={height as number} data={data as unknown[]} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.14} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <CleanAxes />
      <Area
        {...LINE}
        dataKey={dataKey}
        name={label}
        stroke={color}
        fill={`url(#${gradient})`}
      />
    </AreaChart>
  );
});

/** Two-series comparison bars. */
export const ComparisonBarChart = React.memo(function ComparisonBarChart({
  data,
  keyA = "a",
  keyB = "b",
  labelA = "A",
  labelB = "B",
  colorA = CHART_COLORS.accent,
  colorB = CHART_COLORS.navy,
  width,
  height,
}: {
  data: readonly { label: string }[] & readonly Record<string, unknown>[];
  keyA?: string;
  keyB?: string;
  labelA?: string;
  labelB?: string;
  colorA?: string;
  colorB?: string;
} & ChartSize) {
  return (
    <BarChart width={width as number} height={height as number} data={data as unknown[]} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
      <CartesianGrid {...GRID} />
      <XAxis dataKey="label" {...AXIS} />
      <YAxis {...AXIS} tickFormatter={COMPACT} width={44} />
      <Tooltip content={<ChartTooltip />} cursor={CURSOR} />
      <Legend iconType="circle" iconSize={8} wrapperStyle={LEGEND_STYLE} />
      <Bar dataKey={keyA} name={labelA} fill={colorA} {...BAR} />
      <Bar dataKey={keyB} name={labelB} fill={colorB} {...BAR} />
    </BarChart>
  );
});

/** Distribution donut with legend. */
export const DistributionDonutChart = React.memo(function DistributionDonutChart({
  data,
  colors = CHART_COLORS.series,
  innerRadius = "68%",
  width,
  height,
}: {
  data: readonly SeriesPoint[];
  colors?: readonly string[];
  innerRadius?: string | number;
} & ChartSize) {
  const total = data.reduce((sum, d) => sum + d.value, 0);
  return (
    <PieChart width={width as number} height={height as number}>
      <Tooltip content={<ChartTooltip formatter={COMPACT} />} />
      <Pie data={data as unknown[]} dataKey="value" nameKey="label" {...DONUT} innerRadius={innerRadius} paddingAngle={data.length > 1 ? 3 : 0} label={false}>
        {data.map((entry, i) => (
          <Cell key={`${entry.label}-${i}`} fill={colors[i % colors.length]} />
        ))}
        {/* Label (not a fixed <text>) so the figure stays centred whatever height the legend takes. */}
        <Label value={formatCompact(total)} position="center" className="tabular-nums" style={{ fontSize: 22, fontWeight: 700, fill: PALETTE.navy }} />
      </Pie>
      <Legend
        verticalAlign="bottom"
        height={36}
        iconType="circle"
        iconSize={8}
        formatter={(value: string) => {
          const entry = data.find((d) => d.label === value);
          const pct = total > 0 ? Math.round(((entry?.value ?? 0) / total) * 100) : 0;
          return `${value} ${entry?.value ?? 0} (${pct}%)`;
        }}
        wrapperStyle={LEGEND_STYLE}
      />
    </PieChart>
  );
});

/** Horizontal funnel: stages rendered as descending bars. */
export const FunnelBarChart = React.memo(function FunnelBarChart({
  data,
  color = CHART_COLORS.accent,
  width,
  height,
}: {
  data: readonly SeriesPoint[];
  color?: string;
} & ChartSize) {
  return (
    <BarChart width={width as number} height={height as number} data={data as unknown[]} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
      <CartesianGrid {...GRID} />
      <XAxis type="number" {...AXIS} tickFormatter={COMPACT} />
      <YAxis type="category" dataKey="label" {...AXIS} width={100} />
      <Tooltip content={<ChartTooltip formatter={COMPACT} />} cursor={CURSOR} />
      <Bar dataKey="value" fill={color} radius={[0, 6, 6, 0]} maxBarSize={38} />
    </BarChart>
  );
});
