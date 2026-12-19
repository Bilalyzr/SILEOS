/**
 * Campus analytics kit (Phase 6): KPI cards and charts on the Campus palette
 * (copper/orange accent, slate-navy neutrals, muted semantic green/amber/red).
 * Every chart degrades to a skeleton while loading and an empty state when
 * there is no data — never a blank box or a crash.
 */
import * as React from "react";
import { ChartTooltip, tickFormatterFor, formatCompact } from "./ChartTooltip";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TrendingDown, TrendingUp } from "lucide-react";

const TICK = { fontSize: 12, fill: "#64748b" };
const INR = tickFormatterFor("inr");
const COMPACT = tickFormatterFor("compact");

// Campus palette tokens
export const CHART_COLORS = {
  accent: "#ff751f",
  accentSoft: "#ffb875",
  navy: "#454c58",
  slate: "#8a93a0",
  green: "#3d8b5f",
  amber: "#d99a2b",
  red: "#c0392b",
  series: ["#ff751f", "#454c58", "#3d8b5f", "#d99a2b", "#c0392b", "#8a93a0"],
};

export type TimeRange = "7D" | "30D" | "Term" | "YTD";

export const RANGE_DAYS: Record<TimeRange, number> = {
  "7D": 7,
  "30D": 30,
  Term: 90,
  YTD: 365,
};

export const TIME_RANGES: readonly TimeRange[] = ["7D", "30D", "Term", "YTD"];

// ---------------------------------------------------------------------------
// KpiCard
// ---------------------------------------------------------------------------

export interface KpiCardProps {
  label: string;
  value: React.ReactNode;
  /** Optional delta vs the previous period, e.g. "+4.2%" or "-2". */
  delta?: string;
  /** Direction implied by the delta (drives the arrow + tone). */
  deltaDirection?: "up" | "down";
  /** "good" = green when up, "bad" = red when up. Default neutral. */
  deltaTone?: "good" | "bad" | "neutral";
  /** Plain one-line context under the value (no trend arrow), e.g. "2 marked, 2 pending". */
  detail?: string;
  icon?: React.ReactNode;
  loading?: boolean;
}

export function KpiCard({ label, value, delta, deltaDirection, deltaTone = "neutral", detail, icon, loading }: KpiCardProps) {
  const ToneIcon = deltaDirection === "down" ? TrendingDown : TrendingUp;
  const toneClass =
    deltaTone === "good" ? "text-green-700" : deltaTone === "bad" ? "text-red-700" : "text-ink-500";
  return (
    <div className="rounded-xl border border-ink-900/10 bg-limestone-50 px-4 py-3" data-testid="kpi-card">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs uppercase tracking-wider text-ink-500">{label}</p>
        {icon ? <span className="text-ink-400">{icon}</span> : null}
      </div>
      {loading ? (
        <div className="mt-2 h-7 w-24 animate-pulse rounded bg-ink-900/10" />
      ) : (
        <p className="mt-1 text-2xl font-semibold tabular-nums text-ink-900">{value}</p>
      )}
      {detail && !loading ? <p className="mt-1 text-xs tabular-nums text-ink-500">{detail}</p> : null}
      {delta && !loading ? (
        <p className={`mt-1 flex items-center gap-1 text-xs font-medium ${toneClass}`}>
          <ToneIcon size={12} /> {delta}
        </p>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// ChartCard (title + time-range selector + skeleton/empty)
// ---------------------------------------------------------------------------

export interface ChartCardProps {
  title: string;
  subtitle?: string;
  /** Show the 7D/30D/Term/YTD selector. */
  rangeSelector?: boolean;
  range?: TimeRange;
  onRangeChange?: (range: TimeRange) => void;
  loading?: boolean;
  /** When true (no data), renders the empty state instead of the chart. */
  empty?: boolean;
  emptyMessage?: string;
  /** Fixed pixel height for the chart area. */
  height?: number;
  children: React.ReactNode;
}

export function ChartCard({
  title,
  subtitle,
  rangeSelector = false,
  range = "30D",
  onRangeChange,
  loading = false,
  empty = false,
  emptyMessage = "No data for this period yet.",
  height = 240,
  children,
}: ChartCardProps) {
  return (
    <div className="rounded-xl border border-ink-900/10 bg-limestone-50 p-4" data-testid="chart-card">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-ink-900">{title}</h3>
          {subtitle ? <p className="text-xs text-ink-500">{subtitle}</p> : null}
        </div>
        {rangeSelector ? (
          <div className="flex overflow-hidden rounded-pill border border-ink-900/15" role="group" aria-label="Time range">
            {TIME_RANGES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onRangeChange?.(r)}
                className={`px-2.5 py-1 text-xs font-medium transition-colors ${
                  range === r ? "bg-ink-900 text-limestone-50" : "bg-transparent text-ink-600 hover:bg-ink-900/5"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {loading ? (
        <div style={{ height }} className="w-full animate-pulse rounded-lg bg-ink-900/10" />
      ) : empty ? (
        <div style={{ height }} className="flex items-center justify-center rounded-lg border border-dashed border-ink-900/15">
          <p className="text-sm text-ink-500">{emptyMessage}</p>
        </div>
      ) : (
        <div style={{ height }}>
          <ResponsiveContainer width="100%" height="100%">
            {children as React.ReactElement}
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Charts (visual discipline: no axis lines, subtle dashed horizontal grid,
// 12px muted compact ticks, monotone curves, soft bars, thin donuts)
// ---------------------------------------------------------------------------

function CleanAxes({ unit }: { unit?: "inr" | "compact" | "percent" | undefined }) {
  const fmt = unit === "inr" ? INR : unit === "percent" ? tickFormatterFor("percent") : COMPACT;
  return (
    <>
      <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#454c58" strokeOpacity={0.15} />
      <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ ...TICK }} tickFormatter={(v: string) => String(v)} />
      <YAxis axisLine={false} tickLine={false} tick={{ ...TICK }} tickFormatter={(v: number) => fmt(v)} width={52} />
      <Tooltip content={<ChartTooltip />} cursor={{ fill: "#454c5810" }} />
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
  return (
    <AreaChart width={width as number} height={height as number} data={data as unknown[]} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
      <defs>
        <linearGradient id={`grad-${label}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="5%" stopColor={color} stopOpacity={0.16} />
          <stop offset="95%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <CleanAxes />
      <Area
        type="monotone"
        dataKey={dataKey}
        name={label}
        stroke={color}
        strokeWidth={2}
        dot={false}
        activeDot={{ r: 5 }}
        fill={`url(#grad-${label})`}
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
      <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#454c58" strokeOpacity={0.15} />
      <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "#64748b" }} />
      <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "#64748b" }} tickFormatter={COMPACT} width={44} />
      <Tooltip content={<ChartTooltip />} cursor={{ fill: "#454c5810" }} />
      <Legend wrapperStyle={{ fontSize: 11 }} />
      <Bar dataKey={keyA} name={labelA} fill={colorA} radius={[6, 6, 0, 0]} maxBarSize={34} />
      <Bar dataKey={keyB} name={labelB} fill={colorB} radius={[6, 6, 0, 0]} maxBarSize={34} />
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
      <Pie
        data={data as unknown[]}
        dataKey="value"
        nameKey="label"
        innerRadius={innerRadius}
        outerRadius="88%"
        paddingAngle={3}
        cornerRadius={4}
        stroke="none"
        label={false}
      >
        {data.map((entry, i) => (
          <Cell key={`${entry.label}-${i}`} fill={colors[i % colors.length]} />
        ))}
      </Pie>
      <text
        x="50%"
        y="50%"
        textAnchor="middle"
        dominantBaseline="central"
        style={{ fontSize: 22, fontWeight: 650, fill: "#111827", fontVariantNumeric: "tabular-nums" }}
      >
        {formatCompact(total)}
      </text>
      <Legend
        verticalAlign="bottom"
        height={36}
        formatter={(value: string) => {
          const entry = data.find((d) => d.label === value);
          const pct = total > 0 ? Math.round(((entry?.value ?? 0) / total) * 100) : 0;
          return `${value} — ${entry?.value ?? 0} (${pct}%)`;
        }}
        wrapperStyle={{ fontSize: 11 }}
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
      <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#454c58" strokeOpacity={0.15} />
      <XAxis type="number" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "#64748b" }} tickFormatter={COMPACT} />
      <YAxis type="category" dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "#64748b" }} width={110} />
      <Tooltip content={<ChartTooltip formatter={COMPACT} />} cursor={{ fill: "#454c5810" }} />
      <Bar dataKey="value" fill={color} radius={[0, 6, 6, 0]} maxBarSize={34} />
    </BarChart>
  );
});
