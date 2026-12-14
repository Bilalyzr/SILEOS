import type { HostelBlock, HostelComplaint } from "@/api/campus-hostel";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { formatDate, formatTime } from "@/components/institutions/CampusOsPrimitives";
import { CATEGORY_LABEL, canHoldBed, isOpenState } from "../complaint-helpers";
import { PriorityBadge, TicketStatus } from "./ComplaintBadges";
import { TicketAssign } from "./TicketAssign";
import { TicketBedLink } from "./TicketBedLink";
import { TicketSteps } from "./TicketSteps";

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div><dt className="text-xs uppercase tracking-wide text-ink-500">{label}</dt><dd className="text-sm text-ink-900">{children}</dd></div>
);

/** One ticket: details, assignment, bed maintenance link and the lifecycle moves. Controls need the manage permission. */
export function TicketDrawer({ iid, complaint, blocks, onClose, onChanged }: { iid: number; complaint: HostelComplaint | null; blocks: readonly HostelBlock[]; onClose: () => void; onChanged: () => void }) {
  const c = complaint;
  return (
    <DetailDrawer open={!!c} onClose={onClose} title={c ? c.title : ""}>
      {c && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2"><TicketStatus complaint={c} /><PriorityBadge priority={c.priority} /></div>
          <dl className="grid grid-cols-2 gap-3">
            <Field label="Category">{CATEGORY_LABEL[c.category]}</Field>
            <Field label="Where">{c.room_number ? `${c.block_name ?? ""} · room ${c.room_number}` : "Not tied to a room"}</Field>
            <Field label="Reported by">{c.raised_by_name ?? "—"}</Field>
            <Field label="SLA due">{formatDate(c.sla_due_at)} {formatTime(c.sla_due_at)}</Field>
          </dl>
          {c.description && <p className="whitespace-pre-wrap rounded-lg bg-ink-900/5 px-3 py-2 text-sm">{c.description}</p>}
          <PermissionGate permission="hostel.complaints.manage">
            {(c.status === "open" || c.status === "assigned") && <TicketAssign iid={iid} complaint={c} onChanged={onChanged} />}
            {canHoldBed(c) && <TicketBedLink iid={iid} complaint={c} blocks={blocks} onChanged={onChanged} />}
            <TicketSteps iid={iid} complaint={c} onChanged={onChanged} />
          </PermissionGate>
          {!isOpenState(c.status) && c.blocks_bed && <p className="text-xs text-ink-500">The bed was returned to service when this ticket was {c.status}.</p>}
        </div>
      )}
    </DetailDrawer>
  );
}
