import type { HostelMe } from "@/api/campus-hostel";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { formatMoney } from "@/components/institutions/CampusOsPrimitives";
import { FEE_LABEL } from "./student-helpers";

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div><dt className="text-xs text-ink-500">{label}</dt><dd className="font-medium text-ink-900">{children}</dd></div>
);

/** Where the resident lives, who with, who runs it, the curfew and the fee state. */
export function RoomCard({ me }: { me: HostelMe }) {
  const a = me.allocation, d = me.details;
  if (!a || !d) return null;
  return (
    <section className="rounded-xl border border-ink-900/10 bg-white p-5" aria-label="My room">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-ink-900">{a.block_name} · Room {a.room_number}</h2>
        <StatusBadge status={d.fee_status === "paid" ? "approved" : d.fee_status === "overdue" ? "rejected" : "pending"} label={FEE_LABEL[d.fee_status]} />
      </div>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Row label="Floor">{d.floor || "—"}</Row>
        <Row label="Bed">{a.bed_code ?? "—"}</Row>
        <Row label="Room type">{d.room_type ? d.room_type.replace(/_/g, " ") : "—"}</Row>
        <Row label="Curfew">{d.curfew_time ?? "Not set"}</Row>
        <Row label="Warden">{d.warden ? `${d.warden.name ?? "Warden"}${d.warden.email ? ` · ${d.warden.email}` : ""}` : "Not assigned yet"}</Row>
        <Row label="Roommates">{d.roommates.length ? d.roommates.join(", ") : "You have the room to yourself"}</Row>
      </dl>
      {d.fee_balance > 0 && <p className="mt-4 text-sm text-ink-700">Balance to pay: <span className="font-semibold tabular-nums">{formatMoney(d.fee_balance)}</span>. Pay it from My fees.</p>}
    </section>
  );
}
