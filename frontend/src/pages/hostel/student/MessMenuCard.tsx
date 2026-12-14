import type { MessMenuDay } from "@/api/campus-hostel";
import { DAY_LABEL, MEALS, MEAL_LABEL, fullWeek } from "../mess-helpers";
import { todayIndex } from "./student-helpers";

/** The weekly menu, today highlighted. */
export function MessMenuCard({ menu }: { menu: readonly MessMenuDay[] }) {
  const week = fullWeek(menu);
  const empty = week.every((d) => MEALS.every((m) => !d[m]));
  if (empty) return <p className="rounded-xl border border-dashed border-ink-900/20 p-6 text-center text-sm text-ink-700">The mess has not published a menu yet.</p>;
  return (
    <div className="overflow-x-auto rounded-xl border border-ink-900/10 bg-white">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="bg-limestone-50 text-xs uppercase tracking-wide text-ink-500">
          <tr><th className="px-3 py-2">Day</th>{MEALS.map((m) => <th key={m} className="px-3 py-2">{MEAL_LABEL[m]}</th>)}</tr>
        </thead>
        <tbody>
          {week.map((d) => (
            <tr key={d.day_of_week} className={`border-t border-ink-900/10 ${d.day_of_week === todayIndex() ? "bg-amber-50/60" : ""}`}>
              <th scope="row" className="px-3 py-2 font-medium text-ink-900">{DAY_LABEL[d.day_of_week]}{d.day_of_week === todayIndex() ? " (today)" : ""}</th>
              {MEALS.map((m) => <td key={m} className="px-3 py-2 text-ink-700">{d[m] || "—"}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
