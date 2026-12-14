import type { RollCallEntry } from "@/api/campus-hostel";
import { countStatuses, type Draft } from "../rollcall-helpers";

/** Live counts. They follow the unsaved marks too, so the warden sees the round as it is being taken. */
export function RollCountStrip({ entries, draft }: { entries: readonly RollCallEntry[]; draft: Draft }) {
  const c = countStatuses(entries, draft);
  const cells: { label: string; value: number; tone: string }[] = [
    { label: "Total residents", value: c.total, tone: "text-ink-900" },
    { label: "Present", value: c.present, tone: "text-emerald-700" },
    { label: "Absent (unexcused)", value: c.absent, tone: c.absent ? "text-rose-700" : "text-ink-900" },
    { label: "Late", value: c.late, tone: c.late ? "text-amber-700" : "text-ink-900" },
    { label: "On approved leave", value: c.on_leave, tone: "text-sky-700" },
    { label: "Sick bay", value: c.sick_bay, tone: "text-violet-700" },
  ];
  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6" aria-label="Roll call counts">
      {cells.map((cell) => (
        <div key={cell.label} className="rounded-lg border border-ink-900/10 bg-white px-3 py-2">
          <dt className="text-[11px] uppercase tracking-wide text-ink-500">{cell.label}</dt>
          <dd className={`text-xl font-semibold tabular-nums ${cell.tone}`}>{cell.value}</dd>
        </div>
      ))}
      {c.unmarked > 0 && <p className="col-span-full text-xs text-ink-500"><span className="tabular-nums">{c.unmarked}</span> not marked yet.</p>}
    </dl>
  );
}
