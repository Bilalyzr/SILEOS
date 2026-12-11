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

/** Unified recharts tooltip on the sashalms popover surface. */
export function ChartTooltip({ active, payload, label, formatter = formatCompact, labelPrefix }: ChartTooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div
      style={{
        background: "#fff",
        border: "1px solid #e4e7ec",
        borderRadius: 12,
        boxShadow: "0 1px 2px #10182808",
        padding: "8px 12px",
        fontSize: 12,
        color: "#111827",
      }}
    >
      {label !== undefined && label !== "" ? (
        <div style={{ fontWeight: 600, marginBottom: 4, fontVariantNumeric: "tabular-nums" }}>
          {labelPrefix ? `${labelPrefix} · ` : ""}
          {String(label)}
        </div>
      ) : null}
      {payload.map((entry, i) => (
        <div
          key={`${entry.dataKey ?? entry.name}-${i}`}
          style={{ display: "flex", alignItems: "center", gap: 6, fontVariantNumeric: "tabular-nums" }}
        >
          {entry.color ? (
            <span
              style={{ width: 8, height: 8, borderRadius: "50%", background: entry.color, display: "inline-block" }}
            />
          ) : null}
          <span style={{ color: "#3d4c68" }}>{entry.name}:</span>
          <span style={{ fontWeight: 600 }}>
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
