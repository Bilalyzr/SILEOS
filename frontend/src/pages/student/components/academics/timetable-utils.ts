/** Pure helpers that turn /pilot/events into a weekly timetable and a live "current / next class". */
import { addDays, format, isValid, parseISO, startOfWeek } from "date-fns";
import type { PilotEvent } from "./campus-api";

export const DAY_LABELS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

const start = (e: PilotEvent) => parseISO(e.starts_at);
const end = (e: PilotEvent) => parseISO(e.ends_at);
const valid = (e: PilotEvent) => isValid(start(e)) && isValid(end(e));

export const isClass = (e: PilotEvent) => (e.kind ?? "").toLowerCase() === "class";

/** Monday to Sunday of the week containing `now`. */
export function weekRange(now: Date): { from: Date; to: Date } {
  const from = startOfWeek(now, { weekStartsOn: 1 });
  return { from, to: addDays(from, 7) };
}

/** Monday = 0 ... Sunday = 6. */
export const weekdayIndex = (d: Date) => (d.getDay() + 6) % 7;

export function groupByWeekday(events: readonly PilotEvent[]): PilotEvent[][] {
  const days: PilotEvent[][] = DAY_LABELS.map(() => []);
  for (const e of events.filter((x) => isClass(x) && valid(x))) days[weekdayIndex(start(e))]?.push(e);
  return days.map((d) => d.sort((a, b) => start(a).getTime() - start(b).getTime()));
}

export function currentAndNext(events: readonly PilotEvent[], now: Date): { current: PilotEvent | null; next: PilotEvent | null } {
  const classes = events.filter((e) => isClass(e) && valid(e)).sort((a, b) => start(a).getTime() - start(b).getTime());
  const t = now.getTime();
  return {
    current: classes.find((e) => start(e).getTime() <= t && end(e).getTime() > t) ?? null,
    next: classes.find((e) => start(e).getTime() > t) ?? null,
  };
}

export const timeRange = (e: PilotEvent) => (valid(e) ? `${format(start(e), "p")} - ${format(end(e), "p")}` : "—");
