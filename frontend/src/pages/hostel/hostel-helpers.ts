/** Pure helpers for the hostel screens: no React, no network, easy to test. */
import type { BedStatus, BlockGender, HostelBed, HostelBlock, HostelRoom, MemberGender, RoomInput } from "@/api/campus-hostel";

export const BED_LABEL: Record<BedStatus, string> = {
  available: "Available",
  occupied: "Occupied",
  reserved: "Reserved",
  maintenance: "Maintenance",
};

/** Chip colours (design-token classes) per bed state. */
export const BED_CLASS: Record<BedStatus, string> = {
  available: "border-emerald-300 bg-emerald-50 text-emerald-800",
  occupied: "border-ink-900/20 bg-ink-900/10 text-ink-800",
  reserved: "border-sky-300 bg-sky-50 text-sky-800",
  maintenance: "border-amber-300 bg-amber-50 text-amber-800",
};

export const POLICY_LABEL: Record<BlockGender, string> = { any: "Coed", male: "Boys", female: "Girls", staff: "Staff" };

export const blockTitle = (block: HostelBlock) => `${block.name} · ${POLICY_LABEL[block.gender]}`;

/** One room as the save call wants it: every field the server stores, so nothing resets. */
export function toRoomInput(room: HostelRoom, patch: Partial<RoomInput> = {}): RoomInput {
  return {
    number: room.number,
    floor: room.floor,
    room_type: room.room_type,
    capacity: room.capacity,
    active: room.active,
    ac_type: room.ac_type,
    fee_plan_id: room.fee_plan_id,
    amenities: [...room.amenities],
    ...patch,
  };
}

/**
 * The full room list to send to PUT /blocks/{id}/rooms, which REPLACES the block's rooms:
 * anything left out is deleted. Every existing room is round-tripped untouched except the
 * one being edited, and a new room is appended.
 */
export function roomsPayload(block: HostelBlock, change: { edit?: { roomId: number; patch: Partial<RoomInput> }; add?: RoomInput }): RoomInput[] {
  const rooms = block.rooms.map((room) => toRoomInput(room, change.edit && change.edit.roomId === room.id ? change.edit.patch : {}));
  return change.add ? [...rooms, change.add] : rooms;
}

export interface FloorGroup {
  floor: string;
  rooms: HostelRoom[];
}

/** Floors in numeric order where they are numbers ("2" before "10"), unnamed floors last. */
export function groupByFloor(rooms: readonly HostelRoom[]): FloorGroup[] {
  const map = new Map<string, HostelRoom[]>();
  for (const room of rooms) {
    const key = room.floor.trim();
    map.set(key, [...(map.get(key) ?? []), room]);
  }
  return [...map.entries()]
    .sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b, undefined, { numeric: true })))
    .map(([floor, list]) => ({ floor, rooms: [...list].sort((x, y) => x.number.localeCompare(y.number, undefined, { numeric: true })) }));
}

export function bedCounts(beds: readonly HostelBed[]): Record<BedStatus, number> {
  const out: Record<BedStatus, number> = { available: 0, occupied: 0, reserved: 0, maintenance: 0 };
  for (const bed of beds) out[bed.status] += 1;
  return out;
}

export const blockBeds = (block: HostelBlock): HostelBed[] => block.rooms.flatMap((room) => room.beds);

/**
 * Whether a student may be offered a block. A hint only: the server enforces the policy.
 *  ok       fits (or the block takes everyone)
 *  needs    the block is boys/girls and the student's gender is not on file yet
 *  mismatch the block is the other gender
 *  closed   a staff block
 */
export function genderFit(block: Pick<HostelBlock, "gender">, gender: MemberGender | null | ""): "ok" | "needs" | "mismatch" | "closed" {
  if (block.gender === "any") return "ok";
  if (block.gender === "staff") return "closed";
  if (!gender || gender === "other") return "needs";
  return gender === block.gender ? "ok" : "mismatch";
}

export const feeTone = (status: string): "success" | "warning" | "danger" | "neutral" =>
  status === "paid" ? "success" : status === "due" ? "warning" : status === "overdue" ? "danger" : "neutral";

/** The beds a resident could be moved to or placed on: free beds in active rooms, labelled for a picker. */
export function freeBeds(blocks: readonly HostelBlock[]): { id: number; label: string; blockId: number; floor: string }[] {
  const out: { id: number; label: string; blockId: number; floor: string }[] = [];
  for (const block of blocks) {
    if (!block.active || block.gender === "staff") continue;
    for (const room of block.rooms) {
      if (!room.active) continue;
      for (const bed of room.beds) {
        if (bed.status === "available") out.push({ id: bed.id, label: `${block.name} · ${room.number} · ${bed.bed_code}`, blockId: block.id, floor: room.floor });
      }
    }
  }
  return out;
}
