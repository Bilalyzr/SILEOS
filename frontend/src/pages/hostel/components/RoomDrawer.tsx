import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type HostelBlock, type HostelRoom } from "@/api/campus-hostel";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { Button } from "@/components/ui/button";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { errorMessage, formatMoney } from "@/components/institutions/CampusOsPrimitives";
import { roomsPayload } from "../hostel-helpers";
import { BedRow } from "./BedRow";

const MAX_BEDS = 20;

/** Slide-over for one room: occupants, amenities, fee tier and quick actions. */
export function RoomDrawer({ iid, block, room, occupants, onClose, onEdit, onChanged }: { iid: number; block: HostelBlock; room: HostelRoom | null; occupants: Record<number, string>; onClose: () => void; onEdit: (room: HostelRoom) => void; onChanged: () => void }) {
  const addBed = useMutation({
    mutationFn: (target: HostelRoom) => hostelApi.saveRooms(iid, block.id, roomsPayload(block, { edit: { roomId: target.id, patch: { capacity: target.capacity + 1 } } })),
    onSuccess: () => {
      toast.success("Bed added");
      onChanged();
    },
    onError: (cause) => toast.error(errorMessage(cause, "The bed could not be added.")),
  });
  const tier = room?.fee_plan_id ? "Room-specific fee tier" : block.fee_amount != null ? `${formatMoney(block.fee_amount, block.currency)} (block fee)` : "No fee set";
  return (
    <DetailDrawer
      open={!!room}
      onClose={onClose}
      title={room ? `Room ${room.number} · ${block.name}` : ""}
      footer={
        room ? (
          <PermissionGate permission="hostel.blocks.manage">
            <Button variant="outline" size="sm" disabled={room.capacity >= MAX_BEDS || addBed.isPending} onClick={() => addBed.mutate(room)}>
              Add bed
            </Button>
            <Button size="sm" onClick={() => onEdit(room)}>
              Edit room
            </Button>
          </PermissionGate>
        ) : null
      }
    >
      {room && (
        <div className="space-y-4 text-sm">
          <dl className="grid grid-cols-2 gap-3">
            <div><dt className="text-xs uppercase text-ink-500">Type</dt><dd>{room.room_type}{room.ac_type === "ac" ? " · AC" : ""}</dd></div>
            <div><dt className="text-xs uppercase text-ink-500">Floor</dt><dd>{room.floor || "—"}</dd></div>
            <div><dt className="text-xs uppercase text-ink-500">Fee tier</dt><dd>{tier}</dd></div>
            <div><dt className="text-xs uppercase text-ink-500">Status</dt><dd>{room.active ? "Open" : "Closed"}</dd></div>
          </dl>
          <div>
            <h3 className="text-xs uppercase text-ink-500">Amenities</h3>
            <p>{room.amenities.length ? room.amenities.join(", ") : "None listed"}</p>
          </div>
          <div>
            <h3 className="text-xs uppercase text-ink-500">Beds</h3>
            <ul className="divide-y divide-ink-900/10">
              {room.beds.map((bed) => (
                <BedRow key={bed.id} iid={iid} roomId={room.id} roomNumber={room.number} bed={bed} occupant={bed.current_member_id ? occupants[bed.current_member_id] : undefined} onChanged={onChanged} />
              ))}
            </ul>
          </div>
        </div>
      )}
    </DetailDrawer>
  );
}
