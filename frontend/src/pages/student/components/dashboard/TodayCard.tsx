import { Link } from "react-router-dom";
import { useModuleEnabled } from "@/auth/rbac/usePermission";
import type { TodayNotice, TodayScheduleItem } from "./dashboard-types";
import { studentHref, timeOf } from "./dashboard-helpers";

/** Today's classes and the latest campus notices, five rows each at most. */
export function TodayCard({ schedule, notices }: { schedule: TodayScheduleItem[]; notices: TodayNotice[] }) {
  const noticesOn = useModuleEnabled("NOTICES");
  return (
    <section className="flex h-full min-w-0 flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:border-slate-300/90" data-testid="student-today">
      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <h3 className="text-[15px] font-semibold text-slate-900">Today's classes</h3>
          <Link to="/student/academics" className="shrink-0 text-xs font-medium text-[#EA580C] hover:text-[#C2410C]">View all →</Link>
        </div>
        {schedule.length === 0 ? (
          <p className="text-sm text-slate-500">No classes or events today.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {schedule.slice(0, 5).map((s) => (
              <li key={s.id} className="-mx-2 flex items-baseline justify-between gap-3 rounded-lg px-2 py-3 text-sm transition-colors hover:bg-slate-50/80">
                <span className="min-w-0 truncate text-slate-900">{s.title}</span>
                <span className="shrink-0 text-xs tabular-nums text-slate-500">{timeOf(s.starts_at)}{s.location ? ` · ${s.location}` : ""}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {noticesOn ? <div>
        <h3 className="mb-2 text-[15px] font-semibold text-slate-900">Campus updates</h3>
        {notices.length === 0 ? (
          <p className="text-sm text-slate-500">No new updates.</p>
        ) : (
          <ul className="space-y-2">
            {notices.slice(0, 5).map((n) => (
              <li key={n.id} className="text-sm">
                <Link to={studentHref(n.href, "/student/requests")} className="font-medium text-slate-900 hover:underline">{n.title}</Link>
                {n.detail ? <p className="truncate text-xs text-slate-500">{n.detail}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </div> : null}
    </section>
  );
}
