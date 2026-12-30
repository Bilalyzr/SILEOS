import * as React from "react";

/** The page surface of every dashboard: one width, one gutter, one vertical rhythm. */
export function DashboardCanvas({ children }: { children: React.ReactNode }) {
  return (
    <div data-canvas className="min-h-full bg-[#F8FAFC]">
      <div className="mx-auto min-w-0 max-w-[1440px] space-y-6 px-4 py-6 sm:px-5 lg:px-8">{children}</div>
    </div>
  );
}

export function AnalyticsGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12" data-testid="analytics-grid">{children}</div>;
}

export function ColSpan({ span, children }: { span: 4 | 5 | 6 | 7 | 8 | 12; children: React.ReactNode }) {
  const map = { 4: "lg:col-span-4", 5: "lg:col-span-5", 6: "lg:col-span-6", 7: "lg:col-span-7", 8: "lg:col-span-8", 12: "lg:col-span-12" } as const;
  return <div className={`${map[span]} min-w-0`}>{children}</div>;
}

const BLOCK = "animate-pulse rounded-2xl border border-slate-200/80 bg-white";

/** Band 2 and band 3 placeholders: two charts and two lists. */
export function BandSkeleton() {
  return (
    <>
      <AnalyticsGrid>
        <ColSpan span={8}><div className={`${BLOCK} h-[352px]`} /></ColSpan>
        <ColSpan span={4}><div className={`${BLOCK} h-[352px]`} /></ColSpan>
      </AnalyticsGrid>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2"><div className={`${BLOCK} h-56`} /><div className={`${BLOCK} h-56`} /></div>
    </>
  );
}

/** Same geometry as a loaded dashboard, so nothing jumps when the figures arrive. */
export function DashboardSkeleton({ label = "Loading dashboard" }: { label?: string }) {
  return (
    <DashboardCanvas>
      <div role="status" className="space-y-6">
        <span className="sr-only">{label}</span>
        <div className="h-[52px] w-2/3 max-w-sm animate-pulse rounded-xl bg-slate-200/70" />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <div key={i} className={`${BLOCK} h-[126px]`} />)}
        </div>
        <BandSkeleton />
      </div>
    </DashboardCanvas>
  );
}

/** An explicit, visible error for a dashboard request that failed (never a silent blank page). */
export function DashboardError({ what, error, onRetry }: { what: string; error: unknown; onRetry?: () => void }) {
  const e = error as { response?: { status?: number; data?: { detail?: string } }; message?: string } | null;
  const detail = e?.response?.data?.detail ?? e?.message ?? "Unknown error";
  const status = e?.response?.status ? ` (HTTP ${e.response.status})` : "";
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
      <span>Could not load {what}{status}: {detail}</span>
      {onRetry ? <button type="button" onClick={onRetry} className="rounded-xl border border-rose-300 px-3 py-1 text-xs font-medium hover:bg-rose-100">Retry</button> : null}
    </div>
  );
}
