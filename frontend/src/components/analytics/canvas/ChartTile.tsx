import * as React from "react";
import { ResponsiveContainer } from "recharts";
import { BarChart3 } from "lucide-react";

/** A 352px chart card: title, optional subtitle and legend, then a 240px slot. */
export function ChartTile({ title, subtitle, aside, loading, empty, emptyMessage, children }: {
  title: string;
  subtitle?: string;
  aside?: React.ReactNode;
  /** Kept for callers: every chart body is 240px. */
  fixedHeight?: number;
  loading?: boolean;
  empty?: boolean;
  emptyMessage?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-[352px] min-w-0 flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:border-slate-300/90" data-testid="chart-card">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-[15px] font-semibold text-slate-900" title={title}>{title}</h3>
          {subtitle ? <p className="truncate text-xs text-slate-500">{subtitle}</p> : null}
        </div>
        {aside}
      </div>
      <div className="w-full min-w-0 flex-1 pt-3">
        <div className="h-[240px] min-w-0">
        {loading ? (
          <div className="h-full w-full animate-pulse rounded-xl bg-slate-100" />
        ) : empty ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 rounded-xl bg-slate-50/70 px-4 text-center">
            <BarChart3 className="h-6 w-6 text-slate-300" strokeWidth={1.75} aria-hidden />
            <p className="text-sm text-slate-500">{emptyMessage ?? "No data for this period yet."}</p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={240} minWidth={0}>
            {children as React.ReactElement}
          </ResponsiveContainer>
        )}
      </div>
      </div>
    </div>
  );
}
