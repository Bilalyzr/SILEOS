/**
 * DashboardCanvas (Phase: Campus OS dashboard rebuild) — the ONE locked
 * 3-band layout every Campus OS /dashboard page renders through:
 *
 *   Band 1  Clean header (title + 1-line subtitle | period selector + 1 CTA)
 *           and a uniform 4-KPI row (grid-cols-1 sm:2 xl:4, gap-5).
 *   Band 2  Primary analytics grid — 2–3 charts max on a 12-col grid with
 *           equal heights (340px card / 240px canvas).
 *   Band 3  Lightweight action strip — max 2 compact preview cards, top-5
 *           rows, one "View all →" link per card.
 *
 * Styled strictly with the extracted sashalms tokens (components/analytics/
 * sashaTheme.ts). Forbidden here: search inputs, filter bars, pagination,
 * bulk checkboxes, inline forms, cards-inside-cards.
 */
import * as React from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { ResponsiveContainer } from "recharts";
import { KpiCard, TIME_RANGES, type TimeRange } from "./index";
import { typography, controls, geometry } from "./sashaTheme";

// ---------------------------------------------------------------------------
// KPI strip
// ---------------------------------------------------------------------------

export interface CanvasKpi {
  label: string;
  value: React.ReactNode;
  delta?: string;
  deltaDirection?: "up" | "down";
  deltaTone?: "good" | "bad" | "neutral";
  /** Plain context line under the value (no arrow). */
  detail?: string;
}

export function KpiStrip({ items, loading }: { items: readonly CanvasKpi[]; loading?: boolean }) {
  const four = items.slice(0, 4);
  const slots = four.length < 4 ? [...four, ...Array.from({ length: 4 - four.length }, () => null)] : four;
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
      {slots.map((kpi, i) =>
        kpi ? (
          <KpiCard
            key={kpi.label}
            label={kpi.label}
            value={kpi.value}
            delta={kpi.delta}
            deltaDirection={kpi.deltaDirection}
            deltaTone={kpi.deltaTone}
            detail={kpi.detail}
            loading={loading}
          />
        ) : (
          <div key={`slot-${i}`} className="rounded-xl border border-ink-900/10 bg-limestone-50" style={{ minHeight: 86 }} />
        ),
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Header band
// ---------------------------------------------------------------------------

export interface CanvasHeaderProps<R extends string = TimeRange> {
  title: string;
  subtitle?: string;
  range?: R;
  onRangeChange?: (range: R) => void;
  /** The period buttons, in order. Defaults to 7D / 30D / Term. */
  rangeOptions?: readonly { value: R; label: string }[];
  /** At most ONE primary CTA is rendered. */
  cta?: { label: string; onClick?: () => void; to?: string };
}

export function CanvasHeader<R extends string = TimeRange>({ title, subtitle, range, onRangeChange, rangeOptions, cta }: CanvasHeaderProps<R>) {
  const options = rangeOptions ?? (TIME_RANGES.filter((r) => r !== "YTD").map((r) => ({ value: r, label: r })) as unknown as readonly { value: R; label: string }[]);
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1
          className="tracking-tight text-ink-strong"
          style={{
            fontFamily: typography.fontFamily,
            fontSize: typography.sectionTitleSize,
            fontWeight: typography.sectionTitleWeight,
            lineHeight: 1.2,
          }}
        >
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-1 text-sm" style={{ color: typography.labelColor }}>
            {subtitle}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {range && onRangeChange ? (
          <div
            className="flex overflow-hidden rounded-pill border"
            style={{ borderColor: SEGMENT_BORDER, borderRadius: controls.tabRadius }}
            role="group"
            aria-label="Time range"
          >
            {options.map(({ value: r, label }) => (
              <button
                key={r}
                type="button"
                aria-pressed={range === r}
                onClick={() => onRangeChange(r)}
                className="px-3 py-1.5 text-xs font-medium transition-colors"
                style={
                  range === r
                    ? { background: controls.segmentedActiveBg, color: controls.segmentedActiveText }
                    : { background: controls.segmentedIdleBg, color: controls.segmentedIdleText }
                }
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}
        {cta ? (
          cta.to ? (
            <Link
              to={cta.to}
              className="inline-flex items-center px-4 text-sm font-medium text-white transition-colors"
              style={{
                background: controls.buttonPrimaryBg,
                borderRadius: controls.tabRadius,
                height: controls.buttonHeight,
              }}
            >
              {cta.label}
            </Link>
          ) : (
            <button
              type="button"
              onClick={cta.onClick}
              className="inline-flex items-center px-4 text-sm font-medium text-white transition-colors"
              style={{
                background: controls.buttonPrimaryBg,
                borderRadius: controls.tabRadius,
                height: controls.buttonHeight,
              }}
            >
              {cta.label}
            </button>
          )
        ) : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Band 2 — analytics grid
// ---------------------------------------------------------------------------

const SURFACES = {
  card: "#fff",
  border: "#e4e7ec",
  shadowPanel: "0 1px 2px #10182808",
  panelRadius: "14px",
};

/** Segmented border color for the range selector. */
const SEGMENT_BORDER = "#e4e7ec";

export function ChartTile({
  title,
  loading,
  empty,
  emptyMessage,
  fixedHeight,
  children,
}: {
  title: string;
  /** Render the chart in a ResponsiveContainer of exactly this pixel height (e.g. 240). */
  fixedHeight?: number;
  loading?: boolean;
  empty?: boolean;
  emptyMessage?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className="flex h-[340px] min-w-0 flex-col p-4"
      style={{
        background: SURFACES.card,
        border: `${geometry.borderWidth} solid ${SURFACES.border}`,
        borderRadius: SURFACES.panelRadius,
        boxShadow: SURFACES.shadowPanel,
      }}
    >
      <h3 className="mb-2 text-sm font-semibold text-ink-strong">{title}</h3>
      <div className="h-[240px] min-w-0 flex-1">
        {loading ? (
          <div className="h-full w-full animate-pulse rounded-lg" style={{ background: "#eaeef4" }} />
        ) : empty ? (
          <div className="flex h-full items-center justify-center rounded-lg border border-dashed" style={{ borderColor: SURFACES.border }}>
            <p className="text-sm" style={{ color: "#64748b" }}>
              {emptyMessage ?? "No data for this period yet."}
            </p>
          </div>
        ) : (
          <div className="h-full">
            <ResponsiveContainer width="100%" height={fixedHeight ?? "100%"} minWidth={0} minHeight={fixedHeight ?? 200}>
              {children as React.ReactElement}
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}

export function AnalyticsGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12" data-testid="analytics-grid">
      {children}
    </div>
  );
}

export function ColSpan({ span, children }: { span: 4 | 5 | 6 | 7 | 8 | 12; children: React.ReactNode }) {
  const map = { 4: "lg:col-span-4", 5: "lg:col-span-5", 6: "lg:col-span-6", 7: "lg:col-span-7", 8: "lg:col-span-8", 12: "lg:col-span-12" } as const;
  return <div className={`${map[span]} min-w-0`}>{children}</div>;
}

/** An explicit, visible error for a dashboard request that failed (never a silent blank page). */
export function DashboardError({ what, error, onRetry }: { what: string; error: unknown; onRetry?: () => void }) {
  const e = error as { response?: { status?: number; data?: { detail?: string } }; message?: string } | null;
  const detail = e?.response?.data?.detail ?? e?.message ?? "Unknown error";
  const status = e?.response?.status ? ` (HTTP ${e.response.status})` : "";
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      <span>
        Could not load {what}{status}: {detail}
      </span>
      {onRetry ? (
        <button type="button" onClick={onRetry} className="rounded-pill border border-red-300 px-3 py-1 text-xs font-medium hover:bg-red-100">
          Retry
        </button>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Band 3 — action strip
// ---------------------------------------------------------------------------

export interface ActionStripItem {
  id: React.Key;
  primary: string;
  secondary?: string;
  status?: React.ReactNode;
  /** An optional quick action (a button) shown before the status. */
  action?: React.ReactNode;
}

export function ActionStripCard({
  title,
  viewAllTo,
  viewAllLabel = "View all →",
  items,
  emptyMessage = "Nothing pending.",
}: {
  title: string;
  viewAllTo?: string;
  viewAllLabel?: string;
  /** Top 5 rows maximum — extra rows are dropped. */
  items: readonly ActionStripItem[];
  emptyMessage?: string;
}) {
  const top = items.slice(0, 5);
  return (
    <div
      className="flex h-full flex-col p-4"
      style={{
        background: SURFACES.card,
        border: `${geometry.borderWidth} solid ${SURFACES.border}`,
        borderRadius: SURFACES.panelRadius,
        boxShadow: SURFACES.shadowPanel,
      }}
      data-testid="action-strip"
    >
      <h3 className="mb-2 text-sm font-semibold text-ink-strong">{title}</h3>
      {top.length === 0 ? (
        <p className="py-4 text-sm" style={{ color: "#64748b" }}>
          {emptyMessage}
        </p>
      ) : (
        <ul className="divide-y" style={{ borderColor: SURFACES.border }}>
          {top.map((item) => (
            <li key={String(item.id)} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span className="min-w-0 truncate font-medium text-ink-strong">{item.primary}</span>
              <span className="flex shrink-0 items-center gap-2">
                {item.secondary ? (
                  <span className="text-xs" style={{ color: "#64748b" }}>
                    {item.secondary}
                  </span>
                ) : null}
                {item.status}
                {item.action}
                <ChevronRight size={14} style={{ color: "#94a3b8" }} />
              </span>
            </li>
          ))}
        </ul>
      )}
      {viewAllTo ? (
        <div className="mt-auto pt-2">
          <Link to={viewAllTo} className="text-sm font-medium" style={{ color: controls.buttonPrimaryBg }}>
            {viewAllLabel}
          </Link>
        </div>
      ) : null}
    </div>
  );
}

