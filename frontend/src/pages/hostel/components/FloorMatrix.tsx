import type { HostelBlock, HostelRoom } from "@/api/campus-hostel";
import { CampusOsEmpty } from "@/components/institutions/CampusOsPrimitives";
import { groupByFloor } from "../hostel-helpers";
import { BedLegend } from "./BedChip";
import { RoomCard } from "./RoomCard";

/** Floor → room cards → bed chips for one block. */
export function FloorMatrix({ block, onOpen }: { block: HostelBlock; onOpen: (room: HostelRoom) => void }) {
  if (!block.rooms.length) {
    return <CampusOsEmpty title="No rooms yet" description="Add a room to start placing beds in this block." />;
  }
  return (
    <div className="space-y-5">
      <BedLegend />
      {groupByFloor(block.rooms).map((group) => (
        <section key={group.floor || "none"} aria-label={group.floor ? `Floor ${group.floor}` : "Unassigned floor"}>
          <h3 className="mb-2 text-sm font-semibold text-ink-700">{group.floor ? `Floor ${group.floor}` : "No floor set"}</h3>
          <div className="flex flex-wrap gap-3">
            {group.rooms.map((room) => (
              <RoomCard key={room.id} room={room} onOpen={onOpen} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
