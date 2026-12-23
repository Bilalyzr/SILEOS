import { Link } from "react-router-dom";
import { useModuleEnabled } from "@/auth/rbac/usePermission";
import type { TodayNotice, TodayScheduleItem } from "./dashboard-types";
import { studentHref, timeOf } from "./dashboard-helpers";

/** Today's classes and the latest campus notices, five rows each at most. */
export function TodayCard({ schedule, notices }: { schedule: TodayScheduleItem[]; notices: TodayNotice[] }) {
  const noticesOn = useModuleEnabled("NOTICES");
  return (
    <section className="flex h-full min-w-0 flex-col gap-4 rounded-xl border border-ink-900/10 bg-white p-4" data-testid="student-today">
      <div>
        <h3 className="mb-2 text-sm font-semibold text-ink-900">Today's classes</h3>
        {schedule.length === 0 ? (
          <p className="text-sm text-ink-500">No classes or events today.</p>
        ) : (
          <ul className="space-y-2">
            {schedule.slice(0, 5).map((s) => (
              <li key={s.id} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-ink-900">{s.title}</span>
                <span className="shrink-0 text-xs tabular-nums text-ink-500">{timeOf(s.starts_at)}{s.location ? ` · ${s.location}` : ""}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {noticesOn ? <div>
        <h3 className="mb-2 text-sm font-semibold text-ink-900">Campus updates</h3>
        {notices.length === 0 ? (
          <p className="text-sm text-ink-500">No new updates.</p>
        ) : (
          <ul className="space-y-2">
            {notices.slice(0, 5).map((n) => (
              <li key={n.id} className="text-sm">
                <Link to={studentHref(n.href, "/student/requests")} className="font-medium text-ink-900 hover:underline">{n.title}</Link>
                {n.detail ? <p className="truncate text-xs text-ink-500">{n.detail}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </div> : null}
    </section>
  );
}
