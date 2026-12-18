/** Academic calendar: every non-class event (exams, holidays, ...) from GET /pilot/events. */
import * as React from "react";
import { CalendarDays } from "lucide-react";
import { format, isValid, parseISO } from "date-fns";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { EmptyState, QueryBoundary } from "./student-ui";
import { usePilotEvents, type PilotEvent } from "./campus-api";
import { isClass, timeRange } from "./timetable-utils";

export function AcademicCalendar({ institutionId }: { institutionId: number }) {
  const query = usePilotEvents(institutionId);
  const months = React.useMemo(() => {
    const groups = new Map<string, PilotEvent[]>();
    const rows = (query.data ?? []).filter((e) => !isClass(e) && isValid(parseISO(e.starts_at)));
    for (const e of rows.sort((a, b) => a.starts_at.localeCompare(b.starts_at))) {
      const key = format(parseISO(e.starts_at), "MMMM yyyy");
      groups.set(key, [...(groups.get(key) ?? []), e]);
    }
    return Array.from(groups.entries());
  }, [query.data]);

  return (
    <QueryBoundary query={query} label="the academic calendar">
      {months.length === 0 ? (
        <EmptyState icon={<CalendarDays size={48} />} text="No exams, holidays or events are on the calendar yet." />
      ) : (
        <div className="space-y-5">
          {months.map(([month, list]) => (
            <section key={month} aria-label={month}>
              <h4 className="mb-2 text-sm font-semibold text-ink-700">{month}</h4>
              <ul className="divide-y divide-ink-900/10 overflow-hidden rounded-lg border border-ink-900/10 bg-white">
                {list.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center gap-3 p-3">
                    <div className="w-16 shrink-0 text-center">
                      <p className="text-lg font-bold tabular-nums text-ink-900">{format(parseISO(e.starts_at), "d")}</p>
                      <p className="text-xs uppercase text-ink-500">{format(parseISO(e.starts_at), "EEE")}</p>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-ink-900">{e.title}</p>
                      <p className="text-xs text-ink-500">{timeRange(e)}{e.location ? ` · ${e.location}` : ""}{e.batch_name ? ` · ${e.batch_name}` : ""}</p>
                    </div>
                    <StatusBadge status={e.kind} label={e.kind} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </QueryBoundary>
  );
}
