/** Mess rebate credit from GET hostel/mess/rebates (the student's own rows). */
import { Utensils } from "lucide-react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { fmtDate, inr, label } from "./fees-helpers";
import type { MessRebate } from "./fees-types";

export function RebatesSection({ rows }: { rows: MessRebate[] }) {
  const credited = rows.reduce((acc, r) => acc + (typeof r.credited === "number" && Number.isFinite(r.credited) ? r.credited : 0), 0);
  return (
    <section>
      <h3 className="mb-3 flex items-center gap-2 font-semibold text-ink-900"><Utensils size={18} className="text-orange-600" /> Hostel mess rebates</h3>
      {rows.length === 0 ? (
        <p className="text-sm text-ink-500">No mess rebate requests on record.</p>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-ink-700">Credited to your hostel fee so far: <b className="tabular-nums">{inr(credited)}</b></p>
          <ul className="divide-y divide-ink-900/5 rounded-lg border border-ink-900/10 bg-white text-sm">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <span>{fmtDate(r.from_date)} to {fmtDate(r.to_date)} · {r.reason || "No reason given"}</span>
                <span className="flex items-center gap-2">
                  <span className="tabular-nums">{r.amount === null ? "Not priced" : inr(r.amount)}</span>
                  <StatusBadge status={r.status} label={label(r.status)} />
                  <span className="text-xs text-ink-500">credit: {label(r.credit_status)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
