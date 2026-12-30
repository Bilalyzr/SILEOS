import { ResponsiveContainer } from "recharts";
import * as React from "react";
import { TIME_RANGES, type TimeRange } from "./ranges";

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
    <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]" data-testid="chart-card">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-semibold text-slate-900">{title}</h3>
          {subtitle ? <p className="text-xs text-slate-500">{subtitle}</p> : null}
        </div>
        {rangeSelector ? (
          <div className="flex overflow-hidden rounded-pill border border-slate-200" role="group" aria-label="Time range">
            {TIME_RANGES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onRangeChange?.(r)}
                className={`px-2.5 py-1 text-xs font-medium transition-colors ${
                  range === r ? "bg-slate-900 text-white" : "bg-transparent text-slate-600 hover:bg-slate-50"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {loading ? (
        <div style={{ height }} className="w-full animate-pulse rounded-lg bg-slate-100" />
      ) : empty ? (
        <div style={{ height }} className="flex items-center justify-center rounded-lg border border-dashed border-slate-200">
          <p className="text-sm text-slate-500">{emptyMessage}</p>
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
