/**
 * ChartTooltip + compact formatters (Phase: chart visual discipline).
 * Matches the sashalms popover surface (white card, hairline border,
 * panel shadow), tabular numerals, colored dot markers and formatted units.
 */

/** ₹-first compact formatter: 1562000 → ₹15.6L, 1200 → ₹1.2K, 92 → ₹92. */
export const formatINRCompact = (value: number): string => {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1_00_00_000) return `${sign}₹${(abs / 1_00_00_000).toFixed(1)}Cr`;
  if (abs >= 1_00_000) return `${sign}₹${(abs / 1_00_000).toFixed(1)}L`;
  if (abs >= 1_000) return `${sign}₹${(abs / 1_000).toFixed(1)}K`;
  return `${sign}₹${Math.round(abs)}`;
};

/** Plain compact formatter: 1200 → 1.2K, 1562000 → 15.6L. */
export const formatCompact = (value: number): string => {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1_00_00_000) return `${sign}${(abs / 1_00_00_000).toFixed(1)}Cr`;
  if (abs >= 1_00_000) return `${sign}${(abs / 1_00_000).toFixed(1)}L`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1)}K`;
  return `${sign}${Math.round(abs)}`;
};

/** Percentage formatter: 0.92 → 92%, 92 → 92%. */
export const formatPct = (value: number): string =>
  `${value <= 1 ? Math.round(value * 100) : Math.round(value)}%`;

type Formatter = (value: number) => string;

export interface ChartTooltipEntry {
  name?: string | number;
  value?: number | string;
  color?: string;
  dataKey?: string | number;
}

export interface ChartTooltipProps {
  active?: boolean;
  payload?: ChartTooltipEntry[];
  label?: string | number;
  /** Unit formatter for values (defaults to plain compact). */
  formatter?: Formatter;
  /** Prefix rendered before each entry name. */
  labelPrefix?: string;
}

/** The one recharts tooltip: white card, series dots, right-aligned figures. */
export function ChartTooltip({ active, payload, label, formatter = formatCompact, labelPrefix }: ChartTooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs shadow-lg shadow-slate-900/5">
      {label !== undefined && label !== "" ? (
        <div className="mb-1 font-bold tabular-nums text-slate-900">
          {labelPrefix ? `${labelPrefix} · ` : ""}
          {String(label)}
        </div>
      ) : null}
      {payload.map((entry, i) => (
        <div key={`${entry.dataKey ?? entry.name}-${i}`} className="flex items-center gap-2 py-0.5">
          {entry.color ? <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: entry.color }} /> : null}
          <span className="text-slate-500">{entry.name}:</span>
          <span className="ml-auto pl-3 font-semibold tabular-nums text-slate-900">
            {typeof entry.value === "number" ? formatter(entry.value) : String(entry.value ?? "")}
          </span>
        </div>
      ))}
    </div>
  );
}

/** Axis tick formatter factory (compact INR / compact / percent). */
export const tickFormatterFor = (kind: "inr" | "compact" | "percent"): Formatter => {
  if (kind === "inr") return formatINRCompact;
  if (kind === "percent") return formatPct;
  return formatCompact;
};
