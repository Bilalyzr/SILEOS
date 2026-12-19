/** Today's Timetable + Notices combined card for the teacher dashboard. */
import { Link } from "react-router-dom";
import { Bell, BookOpen, MapPin } from "lucide-react";
import type { TodayScheduleItem, TodayNotice } from "./dashboard-types";

export function TodayCard({
  schedule,
  notices,
}: {
  schedule: TodayScheduleItem[];
  notices: TodayNotice[];
}) {
  const now = new Date();

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Today's Classes */}
      <div className="rounded-xl bg-white p-4" style={{ border: "1px solid #e4e7ec" }}>
        <h3 className="text-sm font-semibold text-ink-strong flex items-center gap-2">
          <BookOpen size={14} className="text-ink-600" />
          Today's timetable
        </h3>
        <p className="mt-1 text-xs text-ink-500">
          {schedule.length} class{schedule.length === 1 ? "" : "es"} · Tap to join
        </p>

        {schedule.length === 0 ? (
          <div className="mt-4 text-center py-6">
            <BookOpen size={32} className="mx-auto text-ink-200" />
            <p className="mt-2 text-sm text-ink-500">No classes scheduled today.</p>
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {schedule.map((s) => {
              const start = s.starts_at ? new Date(s.starts_at) : new Date();
              const end = s.ends_at ? new Date(s.ends_at) : new Date();
              const timeStr = `${start.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true })} – ${end.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true })}`;
              const isCurrent = start <= now && now <= end;
              const isUpcoming = start > now;

              return (
                <li
                  key={s.id}
                  className={`flex items-center gap-3 rounded-lg p-3 transition ${
                    isCurrent ? "bg-indigo-50 border border-indigo-200" : "hover:bg-limestone-50"
                  }`}
                  style={{ border: "1px solid #e4e7ec" }}
                >
                  <div className="flex items-center gap-2 shrink-0">
                    <div
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isCurrent ? "bg-indigo-500 animate-pulse" : isUpcoming ? "bg-emerald-500" : "bg-slate-300"
                      }`}
                    />
                    <span className="text-[11px] font-mono tabular-nums text-ink-500">{timeStr}</span>
                  </div>
                  <Link
                    to={s.href || "#"}
                    className="flex-1 min-w-0 group"
                  >
                    <p className="text-sm font-medium text-ink-800 group-hover:text-indigo-600 truncate">
                      {s.title}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-500 flex items-center gap-1 truncate">
                      <MapPin size={10} className="shrink-0" />
                      {s.location || "—"} · {s.batch_name}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-400 flex items-center gap-1 truncate">
                      <BookOpen size={10} className="shrink-0" />
                      {s.course_name}
                    </p>
                  </Link>
                  {isCurrent && (
                    <span className="shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                      Live now
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Campus Notices */}
      <div className="rounded-xl bg-white p-4" style={{ border: "1px solid #e4e7ec" }}>
        <h3 className="text-sm font-semibold text-ink-strong flex items-center gap-2">
          <Bell size={14} className="text-ink-600" />
          Campus notices
        </h3>
        <p className="mt-1 text-xs text-ink-500">
          {notices.filter((n) => n.tone === "new").length} unread of {notices.length}
        </p>

        {notices.length === 0 ? (
          <div className="mt-4 text-center py-6">
            <Bell size={32} className="mx-auto text-ink-200" />
            <p className="mt-2 text-sm text-ink-500">No new announcements.</p>
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {notices.map((n) => (
              <li key={n.id} className="rounded-lg p-3 transition hover:bg-limestone-50" style={{ border: "1px solid #e4e7ec" }}>
                <Link to={n.href || "#"} className="block">
                  <div className="flex items-start justify-between gap-2">
                    <p className={`text-sm font-medium truncate ${n.tone === "new" ? "text-ink-900" : "text-ink-700"}`}>
                      {n.title}
                    </p>
                    {n.tone === "new" && (
                      <span className="shrink-0 w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1" title="Unread" />
                    )}
                  </div>
                  <p className="mt-1 text-xs text-ink-500 line-clamp-2">{n.detail}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}