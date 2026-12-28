/** Chronological charges and credits for one child. */
import type { FeeStatement } from "@/types/parent";
import { day, inr } from "./parts";

export function LedgerTable({ name, lines }: { name: string; lines: FeeStatement["ledger"] }) {
  return (
    <section aria-label={`Ledger for ${name}`}>
      <h3 className="mb-2 text-sm font-semibold text-[#0F172A]">Ledger · {name}</h3>
      {lines.length === 0 ? (
        <p className="text-sm text-slate-500">No entries yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm tabular-nums">
            <thead className="bg-slate-50 text-slate-500">
              <tr><th className="p-3 font-medium">Date</th><th className="p-3 font-medium">Entry</th><th className="p-3 text-right font-medium">Amount</th></tr>
            </thead>
            <tbody>
              {lines.map((l, i) => (
                <tr key={i} className="border-t border-slate-100">
                  <td className="p-3">{day(l.date)}</td>
                  <td className="p-3">{l.label}</td>
                  <td className={`p-3 text-right ${l.amount < 0 ? "text-emerald-700" : ""}`}>{l.amount < 0 ? "−" : "+"}{inr.format(Math.abs(l.amount))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
