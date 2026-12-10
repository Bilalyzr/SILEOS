/**
 * Campus analytics kit (Phase 6): KPI cards and charts on the Campus palette
 * (copper/orange accent, slate-navy neutrals, muted semantic green/amber/red).
 * Every chart degrades to a skeleton while loading and an empty state when
 * there is no data — never a blank box or a crash.
 */
import * as React from "react";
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
  icon?: React.ReactNode;
  loading?: boolean;
}

export function KpiCard({ label, value, delta, deltaDirection, deltaTone = "neutral", icon, loading }: KpiCardProps) {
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
        <p className="mt-1 text-2xl font-semibold text-ink-900">{value}</p>
      )}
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
// Charts
// ---------------------------------------------------------------------------

export interface SeriesPoint {
  label: string;
  value: number;
}

/** Time-series area chart. */
export function TrendAreaChart({
  data,
  dataKey = "value",
  color = CHART_COLORS.accent,
  label = "Value",
}: {
  data: readonly SeriesPoint[];
  dataKey?: string;
  color?: string;
  label?: string;
}) {
  return (
    <AreaChart data={data as unknown[]} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
      <defs>
        <linearGradient id={`grad-${label}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="5%" stopColor={color} stopOpacity={0.35} />
          <stop offset="95%" stopColor={color} stopOpacity={0.05} />
        </linearGradient>
      </defs>
      <CartesianGrid strokeDasharray="3 3" stroke="#454c5820" />
      <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#454c58" }} tickLine={false} axisLine={false} />
      <YAxis tick={{ fontSize: 11, fill: "#454c58" }} tickLine={false} axisLine={false} width={36} />
      <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #454c5833", fontSize: 12 }} />
      <Area type="monotone" dataKey={dataKey} name={label} stroke={color} strokeWidth={2} fill={`url(#grad-${label})`} />
    </AreaChart>
  );
}

/** Two-series comparison bars. */
export function ComparisonBarChart({
  data,
  keyA = "a",
  keyB = "b",
  labelA = "A",
  labelB = "B",
  colorA = CHART_COLORS.accent,
  colorB = CHART_COLORS.navy,
}: {
  data: readonly { label: string }[] & readonly Record<string, unknown>[];
  keyA?: string;
  keyB?: string;
  labelA?: string;
  labelB?: string;
  colorA?: string;
  colorB?: string;
}) {
  return (
    <BarChart data={data as unknown[]} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
      <CartesianGrid strokeDasharray="3 3" stroke="#454c5820" />
      <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#454c58" }} tickLine={false} axisLine={false} />
      <YAxis tick={{ fontSize: 11, fill: "#454c58" }} tickLine={false} axisLine={false} width={36} />
      <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #454c5833", fontSize: 12 }} />
      <Legend wrapperStyle={{ fontSize: 11 }} />
      <Bar dataKey={keyA} name={labelA} fill={colorA} radius={[4, 4, 0, 0]} />
      <Bar dataKey={keyB} name={labelB} fill={colorB} radius={[4, 4, 0, 0]} />
    </BarChart>
  );
}

/** Distribution donut with legend. */
export function DistributionDonutChart({
  data,
  colors = CHART_COLORS.series,
  innerRadius = "55%",
}: {
  data: readonly SeriesPoint[];
  colors?: readonly string[];
  innerRadius?: string | number;
}) {
  return (
    <PieChart>
      <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #454c5833", fontSize: 12 }} />
      <Legend wrapperStyle={{ fontSize: 11 }} />
      <Pie data={data as unknown[]} dataKey="value" nameKey="label" innerRadius={innerRadius} outerRadius="80%" paddingAngle={2}>
        {data.map((entry, i) => (
          <Cell key={`${entry.label}-${i}`} fill={colors[i % colors.length]} />
        ))}
      </Pie>
    </PieChart>
  );
}

/** Horizontal funnel: stages rendered as descending bars. */
export function FunnelBarChart({
  data,
  color = CHART_COLORS.accent,
}: {
  data: readonly SeriesPoint[];
  color?: string;
}) {
  return (
    <BarChart data={data as unknown[]} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
      <CartesianGrid strokeDasharray="3 3" stroke="#454c5820" horizontal={false} />
      <XAxis type="number" tick={{ fontSize: 11, fill: "#454c58" }} tickLine={false} axisLine={false} />
      <YAxis type="category" dataKey="label" tick={{ fontSize: 11, fill: "#454c58" }} tickLine={false} axisLine={false} width={110} />
      <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #454c5833", fontSize: 12 }} />
      <Bar dataKey="value" fill={color} radius={[0, 6, 6, 0]} />
    </BarChart>
  );
}
