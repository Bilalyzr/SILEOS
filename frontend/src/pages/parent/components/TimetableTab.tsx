/** Weekly timetable, Monday to Saturday, with today's column marked. */
import { parentService } from "@/api/parent";
import { StatusBadge } from "@/components/shared/StatusBadge";
import type { ParentChild, TimetableSlot } from "@/types/parent";
import { Loaded, Note, useChildQuery } from "./parts";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function Slot({ slot }: { slot: TimetableSlot }) {
  const status = slot.status.toUpperCase();
  return (
    <li className="rounded-lg border border-slate-100 bg-slate-50 p-2 text-xs">
      <p className="font-semibold text-[#0F172A]">{slot.course_name}</p>
      <p className="tabular-nums text-slate-500">{slot.start_time.slice(0, 5)}–{slot.end_time.slice(0, 5)}</p>
      <p className="text-slate-500">{[slot.faculty_name, slot.room_no && `Room ${slot.room_no}`].filter(Boolean).join(" · ")}</p>
      {status !== "REGULAR" && (
        <StatusBadge status={status === "CANCELLED" ? "rejected" : "pending"} label={status === "CANCELLED" ? "Cancelled" : "Substitute"} />
      )}
    </li>
  );
}

export function TimetableTab({ child }: { child: ParentChild }) {
  const query = useChildQuery(child, "timetable", parentService.timetable);
  const today = (new Date().getDay() + 6) % 7; // 0 = Monday, as the server counts
  return (
    <Loaded query={query}>
      {(slots) =>
        slots.length === 0 ? (
          <Note>No timetable has been published for this class yet.</Note>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {DAYS.map((name, index) => {
              const mine = slots.filter((s) => s.day_of_week === index).sort((a, b) => a.period_no - b.period_no);
              return (
                <section key={name} aria-label={name} aria-current={index === today ? "date" : undefined}
                  className={`min-w-0 rounded-xl border bg-white p-3 ${index === today ? "border-[#EA580C] bg-orange-50" : "border-slate-200"}`}>
                  <h3 className="mb-2 text-sm font-semibold text-[#0F172A]">{name}{index === today ? " · Today" : ""}</h3>
                  {mine.length === 0 ? <p className="text-xs text-slate-400">No classes</p> : <ul className="space-y-2">{mine.map((s) => <Slot key={s.id} slot={s} />)}</ul>}
                </section>
              );
            })}
          </div>
        )
      }
    </Loaded>
  );
}
