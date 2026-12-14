import type { HostelRoom } from "@/api/campus-hostel";
import { bedCounts } from "../hostel-helpers";
import { BedChip } from "./BedChip";

/** A room as a card: number, type, air conditioning, free-bed count and its bed chips. Click opens the drawer. */
export function RoomCard({ room, onOpen }: { room: HostelRoom; onOpen: (room: HostelRoom) => void }) {
  const counts = bedCounts(room.beds);
  return (
    <button
      type="button"
      onClick={() => onOpen(room)}
      className={`w-48 rounded-xl border border-ink-900/10 bg-white p-3 text-left shadow-sm transition hover:border-ink-900/30 hover:shadow ${room.active ? "" : "opacity-60"}`}
      aria-label={`Room ${room.number}, ${counts.available} of ${room.beds.length} beds free`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold text-ink-900">Room {room.number}</span>
        <span className="text-xs text-ink-500">
          {room.room_type}
          {room.ac_type === "ac" ? " · AC" : ""}
        </span>
      </div>
      <p className="mt-0.5 text-xs text-ink-500">
        {room.active ? `${counts.available} of ${room.beds.length} beds free` : "Closed"}
      </p>
      <div className="mt-2 flex flex-wrap gap-1">
        {room.beds.map((bed) => (
          <BedChip key={bed.id} bed={bed} />
        ))}
      </div>
    </button>
  );
}
