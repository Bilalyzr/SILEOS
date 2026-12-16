/** Aging bucket filter cards (F2 /finance/dues): All Overdue / 0–30 / 31–60 /
 * 61–90 / 90+ days with totals in tabular-nums. */
import { AGING_BUCKETS, formatInr, formatDays, inBucket } from "../finance-helpers";
import type { DefaulterRow } from "@/services/financeService";

export function AgingBuckets({
  rows,
  active,
  onPick,
}: {
  rows: DefaulterRow[];
  active: string;
  onPick: (key: string) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {AGING_BUCKETS.map((b) => {
        const inRows = rows.filter((r) => inBucket(r.oldest_due_age_days, b));
        const total = inRows.reduce((sum, r) => sum + r.total_overdue, 0);
        const isActive = active === b.key;
        return (
          <button
            key={b.key}
            type="button"
            aria-pressed={isActive}
            className={`rounded-xl p-3 text-left transition ${
              isActive ? "bg-ink-900 text-white" : "bg-white text-ink-900 hover:bg-limestone-100"
            }`}
            style={isActive ? undefined : { border: "1px solid #e4e7ec" }}
            onClick={() => onPick(b.key)}
          >
            <p className={`text-xs font-semibold uppercase tracking-wider ${isActive ? "text-white/70" : "text-ink-400"}`}>
              {b.label}
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums">{formatInr(total)}</p>
            <p className={`text-xs tabular-nums ${isActive ? "text-white/70" : "text-ink-500"}`}>
              {inRows.length} student{inRows.length === 1 ? "" : "s"} · oldest {formatDays(
                inRows.reduce((m, r) => Math.max(m, r.oldest_due_age_days), 0),
              )}
            </p>
          </button>
        );
      })}
    </div>
  );
}
