import type { HostelDashboard } from "@/api/campus-hostel";
import { ActionStripCard, type ActionStripItem } from "@/components/analytics/DashboardCanvas";
import { PriorityBadge } from "./ComplaintBadges";

/** The five most urgent open tickets: SLA breached first, then by priority. */
export function TicketsStripCard({ rows }: { rows: HostelDashboard["tickets"] }) {
  const items: ActionStripItem[] = rows.slice(0, 5).map((t) => ({
    id: t.id,
    primary: t.title,
    secondary: t.room_number ? `${t.block_name ?? ""} · ${t.room_number}` : undefined,
    status: (
      <span className="inline-flex items-center gap-1">
        {t.sla_breached && <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">SLA</span>}
        <PriorityBadge priority={t.priority} />
      </span>
    ),
  }));
  return <ActionStripCard title="Urgent maintenance tickets" items={items} viewAllTo="/hostel/complaints" emptyMessage="No open tickets." />;
}
