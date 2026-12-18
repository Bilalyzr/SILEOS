/** Weekly timetable from GET /pilot/events (class events of the student's batches) with a live current / next class banner. */
import * as React from "react";
import { CalendarDays, Clock, DoorOpen, Repeat } from "lucide-react";
import { format, parseISO } from "date-fns";
import { EmptyState, QueryBoundary } from "./student-ui";
import { usePilotEvents, type PilotEvent } from "./campus-api";
import { currentAndNext, DAY_LABELS, groupByWeekday, timeRange, weekdayIndex, weekRange } from "./timetable-utils";

function ClassCard({ event, tag }: { event: PilotEvent; tag?: "current" | "next" }) {
  const ring = tag === "current" ? "ring-2 ring-emerald-400" : tag === "next" ? "ring-2 ring-amber-300" : "";
  return (
    <div className={`space-y-1 rounded-md border border-ink-900/10 bg-white p-2 text-sm ${ring}`} data-testid="class-card">
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 truncate font-medium text-ink-900">{event.title}</p>
        {tag && <span className={`shrink-0 rounded px-1.5 text-[10px] font-semibold uppercase ${tag === "current" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{tag === "current" ? "Now" : "Next"}</span>}
      </div>
      <p className="flex items-center gap-1 text-xs text-ink-500"><Clock size={11} aria-hidden="true" /> {timeRange(event)}</p>
      {event.location ? <p className="flex items-center gap-1 text-xs text-ink-500"><DoorOpen size={11} aria-hidden="true" /> {event.location}</p> : null}
      {event.substitute_name ? <p className="flex items-center gap-1 text-xs font-medium text-amber-700"><Repeat size={11} aria-hidden="true" /> Substitute: {event.substitute_name}</p> : null}
    </div>
  );
}

function Banner({ label, event, tone }: { label: string; event: PilotEvent | null; tone: string }) {
  return (
    <div className={`rounded-lg border p-4 ${tone}`}>
      <p className="text-xs font-semibold uppercase tracking-wide">{label}</p>
      {event ? (
        <>
          <p className="mt-1 font-semibold text-ink-900">{event.title}</p>
          <p className="text-xs text-ink-600">
            {format(parseISO(event.starts_at), "EEE")} · {timeRange(event)}{event.location ? ` · ${event.location}` : ""}
          </p>
        </>
      ) : (
        <p className="mt-1 text-sm text-ink-600">{label === "Current class" ? "No class is running right now." : "No more classes scheduled this week."}</p>
      )}
    </div>
  );
}

export function WeeklyTimetable({ institutionId }: { institutionId: number }) {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const range = React.useMemo(() => weekRange(new Date()), []);
  const query = usePilotEvents(institutionId, range);
  const events = React.useMemo(() => query.data ?? [], [query.data]);
  const days = React.useMemo(() => groupByWeekday(events), [events]);
  const { current, next } = React.useMemo(() => currentAndNext(events, now), [events, now]);
  const hasClasses = days.some((d) => d.length > 0);
  const today = weekdayIndex(now);

  return (
    <QueryBoundary query={query} label="your timetable">
      {!hasClasses ? (
        <EmptyState icon={<CalendarDays size={48} />} text="No classes are scheduled for you this week." />
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Banner label="Current class" event={current} tone="border-emerald-200 bg-emerald-50" />
            <Banner label="Next class" event={next} tone="border-amber-200 bg-amber-50" />
          </div>
          <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
            {days.map((list, idx) =>
              idx === 6 && list.length === 0 ? null : (
                <section key={DAY_LABELS[idx]} aria-label={DAY_LABELS[idx]} className={`min-w-0 space-y-2 rounded-lg p-2 ${idx === today ? "bg-emerald-50/60" : "bg-limestone-50"}`}>
                  <h4 className="text-sm font-semibold text-ink-900">{DAY_LABELS[idx]}{idx === today ? " · today" : ""}</h4>
                  {list.length === 0 ? <p className="text-xs text-ink-400">No classes</p> : list.map((e) => (
                    <ClassCard key={e.id} event={e} tag={current?.id === e.id ? "current" : next?.id === e.id ? "next" : undefined} />
                  ))}
                </section>
              ),
            )}
          </div>
          <p className="text-xs text-ink-500">Faculty names are not exposed to students by the campus calendar; substitutes are shown when assigned.</p>
        </div>
      )}
    </QueryBoundary>
  );
}
