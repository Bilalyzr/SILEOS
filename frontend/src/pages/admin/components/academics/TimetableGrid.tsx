import type { MasterSlot } from "@/types/campus-admin";
import { GRID_DAYS, cellSlots, type Period } from "./grid";

/** Mon–Sat × period grid. Each cell shows what is booked there and opens the editor when clicked. */
export function TimetableGrid({ slots, periods, label, onCell }: {
  slots: readonly MasterSlot[]; periods: readonly Period[]; label: (s: MasterSlot) => { title: string; sub: string };
  onCell: (day: number, period: Period, slot: MasterSlot | null) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-ink-900/10 bg-white">
      <table className="w-full min-w-[720px] border-collapse text-sm" data-testid="timetable-grid">
        <thead>
          <tr className="bg-limestone-100 text-xs text-ink-600">
            <th className="w-24 px-2 py-2 text-left">Period</th>
            {GRID_DAYS.map((d) => <th key={d.n} className="px-2 py-2 text-left">{d.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {periods.map((p) => (
            <tr key={p.no} className="border-t border-ink-900/10 align-top">
              <th className="px-2 py-2 text-left font-normal text-ink-600"><span className="font-medium text-ink-900">P{p.no}</span><br /><span className="text-xs tabular-nums">{p.start}–{p.end}</span></th>
              {GRID_DAYS.map((d) => {
                const here = cellSlots(slots, d.n, p.no);
                return (
                  <td key={d.n} className="p-1">
                    <button
                      type="button" onClick={() => onCell(d.n, p, here[0] ?? null)} aria-label={`${d.label} period ${p.no}`}
                      className="min-h-[52px] w-full rounded-md border border-dashed border-ink-900/15 px-2 py-1 text-left hover:border-copper-500 hover:bg-copper-500/5"
                    >
                      {here.length === 0 ? <span className="text-xs text-ink-400">+ assign</span> : here.map((s) => {
                        const l = label(s);
                        return (
                          <span key={s.id} className={`block ${s.status === "SUBSTITUTE" ? "text-amber-700" : s.status === "CANCELLED" ? "text-ink-400 line-through" : "text-ink-900"}`}>
                            <span className="block truncate text-xs font-medium">{l.title}</span><span className="block truncate text-xs text-ink-500">{l.sub}</span>
                          </span>
                        );
                      })}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
