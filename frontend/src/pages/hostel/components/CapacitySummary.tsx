import type { HostelBlock } from "@/api/campus-hostel";
import { bedCounts, blockBeds } from "../hostel-helpers";

const Stat = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="min-w-[7rem]">
    <dt className="text-xs uppercase tracking-wide text-ink-500">{label}</dt>
    <dd className="text-base font-semibold text-ink-900">{value}</dd>
  </div>
);

/** Warden, curfew and bed counts for the selected block. */
export function CapacitySummary({ block }: { block: HostelBlock }) {
  const counts = bedCounts(blockBeds(block));
  const total = block.rooms.reduce((sum, room) => sum + room.beds.length, 0);
  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-3 rounded-xl border border-ink-900/10 bg-white px-4 py-3" aria-label="Block summary">
      <Stat label="Warden" value={block.warden_name ?? "Not assigned"} />
      <Stat label="Curfew" value={block.curfew_time ?? "Not set"} />
      <Stat label="Floors" value={block.total_floors ?? "—"} />
      <Stat label="Beds" value={total} />
      <Stat label="Occupied" value={`${counts.occupied} of ${total}`} />
      <Stat label="Free" value={counts.available} />
      <Stat label="Maintenance" value={counts.maintenance} />
    </dl>
  );
}
