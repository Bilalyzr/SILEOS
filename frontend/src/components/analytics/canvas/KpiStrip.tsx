import * as React from "react";
import { KpiCard } from "../KpiCard";

export interface CanvasKpi {
  label: string;
  value: React.ReactNode;
  delta?: string;
  deltaDirection?: "up" | "down";
  deltaTone?: "good" | "bad" | "neutral";
  /** Plain context line under the value (no arrow). */
  detail?: string;
}

/** Exactly four slots, so the row never changes shape while figures arrive. */
export function KpiStrip({ items, loading }: { items: readonly CanvasKpi[]; loading?: boolean }) {
  const four = items.slice(0, 4);
  const slots = [...four, ...Array.from({ length: 4 - four.length }, () => null)];
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 xl:gap-5">
      {slots.map((kpi, i) =>
        kpi ? <KpiCard key={kpi.label} {...kpi} loading={loading} />
          : <div key={`slot-${i}`} className="min-h-[126px] animate-pulse rounded-2xl border border-slate-200/80 bg-white" />,
      )}
    </div>
  );
}
