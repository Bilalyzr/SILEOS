/** Band 3: today's class schedule and the pending action queue. Top five rows each, links out, no tables. */
import { Link } from "react-router-dom";
import { ActionStripCard, type ActionStripItem } from "@/components/analytics/DashboardCanvas";
import { clock } from "./dashboard-helpers";
import type { QueueItem, ScheduleItem } from "./dashboard-types";

const linkClass = "text-xs font-semibold text-[#EA580C] hover:underline";
const BADGE = { now: "bg-emerald-100 text-emerald-800", next: "bg-amber-100 text-amber-800" } as const;
const KIND_BADGE: Record<QueueItem["kind"], [string, string]> = {
  grading: ["Grading", "bg-amber-100 text-amber-800"], marks: ["Marks", "bg-sky-100 text-sky-800"], od: ["OD", "bg-rose-100 text-rose-800"],
};

export function ScheduleCard({ schedule }: { schedule: ScheduleItem[] }) {
  const items: ActionStripItem[] = schedule.slice(0, 5).map((s) => ({
    id: s.id,
    primary: `${clock(s.starts_at)}  ${s.title}`,
    secondary: [s.batch_name, s.room].filter(Boolean).join(" · "),
    status: s.state === "now" || s.state === "next"
      ? <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${BADGE[s.state]}`}>{s.state === "now" ? "Now" : "Next"}</span>
      : s.attendance_marked ? <span className="text-[11px] font-medium text-emerald-700">Marked</span> : null,
    action: s.attendance_marked ? null : <Link to="/teacher/academics" className={linkClass}>Mark Attendance →</Link>,
  }));
  return <ActionStripCard title="Today's Class Schedule" viewAllTo="/teacher/academics" items={items} emptyMessage="No classes scheduled for today." />;
}

export function QueueCard({ queue, total }: { queue: QueueItem[]; total: number }) {
  const items: ActionStripItem[] = queue.slice(0, 5).map((q) => ({
    id: q.id,
    primary: q.title,
    secondary: q.detail,
    status: <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${KIND_BADGE[q.kind][1]}`}>{KIND_BADGE[q.kind][0]}</span>,
    action: <Link to={q.href} className={linkClass}>Open →</Link>,
  }));
  return <ActionStripCard title="Pending Action Queue" viewAllTo="/teacher/courses" viewAllLabel={total > 5 ? `View all ${total} →` : "View all →"} items={items} emptyMessage="You're all caught up." />;
}
