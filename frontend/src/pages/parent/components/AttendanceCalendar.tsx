/** A month of the class register. Opens on the latest month with a mark. */
import { useState } from "react";
import type { AttendanceView } from "@/types/parent";

const MARKS: Record<string, [string, string]> = {
  present: ["P", "bg-emerald-100 text-emerald-800"],
  absent: ["A", "bg-red-100 text-red-700"],
  late: ["L", "bg-amber-100 text-amber-800"],
  excused: ["OD", "bg-sky-100 text-sky-800"],
};
const NAMES: Record<string, string> = { present: "Present", absent: "Absent", late: "Late", excused: "On duty" };

const shift = (month: string, by: number) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
};

export function AttendanceCalendar({ records }: { records: AttendanceView["records"] }) {
  const months = records.map((r) => r.day.slice(0, 7)).sort();
  const [picked, setPicked] = useState("");
  if (months.length === 0) return null;
  const month = picked || months[months.length - 1];
  const [year, number] = month.split("-").map(Number);
  const blanks = (new Date(Date.UTC(year, number - 1, 1)).getUTCDay() + 6) % 7; // weeks start on Monday
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const byDay = new Map(records.map((r) => [r.day.slice(0, 10), r.status]));
  const title = new Date(Date.UTC(year, number - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <section aria-label="Attendance calendar" className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Previous month" disabled={month <= months[0]} onClick={() => setPicked(shift(month, -1))} className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-40">‹</button>
        <h3 className="text-sm font-semibold text-[#0F172A]">{title}</h3>
        <button type="button" aria-label="Next month" disabled={month >= months[months.length - 1]} onClick={() => setPicked(shift(month, 1))} className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-40">›</button>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs tabular-nums">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d} className="text-slate-500">{d}</span>)}
        {Array.from({ length: blanks }, (_, i) => <span key={`blank-${i}`} />)}
        {Array.from({ length }, (_, i) => {
          const status = byDay.get(`${month}-${String(i + 1).padStart(2, "0")}`);
          const [short, tone] = MARKS[status ?? ""] ?? ["", "text-slate-400"];
          return (
            <span key={i} className={`rounded-lg py-1 ${tone}`} aria-label={status ? `${i + 1} ${title}: ${NAMES[status] ?? status}` : undefined}>
              {i + 1}
              <span aria-hidden className="block h-4 font-semibold">{short}</span>
            </span>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-slate-500">P present · A absent · L late · OD on duty. Unmarked days are blank.</p>
    </section>
  );
}
