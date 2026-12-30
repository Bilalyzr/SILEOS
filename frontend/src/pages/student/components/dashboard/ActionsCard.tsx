import { Link } from "react-router-dom";
import type { TodayAction } from "./dashboard-types";
import { PRIORITY_CLASS, actionLabel, studentHref } from "./dashboard-helpers";

/** Active goals and tasks: title, detail, a priority badge and a link. Five rows at most. */
export function ActionsCard({ actions }: { actions: TodayAction[] }) {
  const rows = actions.slice(0, 5);
  return (
    <section className="flex h-full min-w-0 flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:border-slate-300/90" data-testid="student-actions">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold text-slate-900">Goals and tasks</h3>
        <Link to="/student/progress" className="shrink-0 text-xs font-medium text-[#EA580C] hover:text-[#C2410C]">View all →</Link>
      </div>
      {rows.length === 0 ? (
        <p className="py-4 text-sm text-slate-500">Nothing needs your attention right now.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {rows.map((a) => (
            <li key={a.id} className="-mx-2 flex items-start justify-between gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-slate-50/80">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-900">{a.title}</p>
                {a.detail ? <p className="truncate text-xs text-slate-500">{a.detail}</p> : null}
                <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-medium capitalize ${PRIORITY_CLASS[a.priority ?? "low"] ?? PRIORITY_CLASS.low}`}>
                  {a.priority ?? "normal"}
                </span>
              </div>
              <Link to={studentHref(a.href, "/student/progress")} className="shrink-0 text-xs font-medium text-[#EA580C] hover:underline">
                {actionLabel(a)} →
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
