import type { ComplaintPriority, HostelComplaint } from "@/api/campus-hostel";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PRIORITY_LABEL, STATUS_LABEL } from "../complaint-helpers";

const PILL = "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold";
const PRIORITY_TONE: Record<ComplaintPriority, string> = {
  low: "border-ink-900/15 bg-white text-ink-700",
  medium: "border-sky-200 bg-sky-50 text-sky-800",
  high: "border-amber-300 bg-amber-50 text-amber-900",
  critical: "border-rose-300 bg-rose-50 text-rose-800",
};

export const PriorityBadge = ({ priority }: { priority: ComplaintPriority }) => <span className={`${PILL} ${PRIORITY_TONE[priority]}`}>{PRIORITY_LABEL[priority]}</span>;

/** The status, plus a quiet rose "SLA breached" mark when the server says an open ticket is past its due time. */
export function TicketStatus({ complaint }: { complaint: HostelComplaint }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <StatusBadge status={complaint.status === "assigned" ? "pending" : complaint.status === "closed" ? "approved" : complaint.status} label={STATUS_LABEL[complaint.status]} />
      {complaint.sla_breached && <span className={`${PILL} border-rose-200 bg-rose-50 text-rose-700`}>SLA breached</span>}
    </span>
  );
}
