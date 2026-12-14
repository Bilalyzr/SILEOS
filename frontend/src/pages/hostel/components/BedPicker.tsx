import { useMemo, useState } from "react";
import type { HostelBlock, MemberGender } from "@/api/campus-hostel";
import { genderFit, POLICY_LABEL } from "../hostel-helpers";

export interface BedChoice {
  roomId: number;
  bedId: number;
  blockId: number;
}

const pick = "campus-select";
/** A floor can legitimately be the empty string, so "nothing chosen" needs its own marker. */
const NOT_CHOSEN = "\u0001";

/**
 * Block → floor → room → available bed. Boys/girls blocks that do not fit the chosen student are
 * left out as a hint; the server still decides. `gender` is null when no student is chosen yet.
 */
export function BedPicker({ blocks, gender, onChange }: { blocks: readonly HostelBlock[]; gender: MemberGender | null | ""; onChange: (choice: BedChoice | null) => void }) {
  const [blockId, setBlockId] = useState<number | "">("");
  const [floor, setFloor] = useState<string | null>(null);
  const [roomId, setRoomId] = useState<number | "">("");
  const [bedId, setBedId] = useState<number | "">("");

  const offered = useMemo(() => blocks.filter((b) => b.active && (gender === null || gender === "" ? b.gender !== "staff" : ["ok", "needs"].includes(genderFit(b, gender)))), [blocks, gender]);
  const block = offered.find((b) => b.id === blockId) ?? null;
  const rooms = (block?.rooms ?? []).filter((r) => r.active && r.beds.some((x) => x.status === "available"));
  const floors = [...new Set(rooms.map((r) => r.floor))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const floorRooms = rooms.filter((r) => floor !== null && r.floor === floor);
  const room = floorRooms.find((r) => r.id === roomId) ?? null;
  const beds = (room?.beds ?? []).filter((b) => b.status === "available");

  const reset = (from: "block" | "floor" | "room") => {
    if (from === "block") setFloor(null);
    if (from !== "room") setRoomId("");
    setBedId("");
    onChange(null);
  };
  return (
    <div className="campus-form-grid">
      <label className="campus-form">
        Block
        <select className={pick} value={blockId} onChange={(e) => { setBlockId(Number(e.target.value) || ""); reset("block"); }}>
          <option value="">Choose a block</option>
          {offered.map((b) => <option key={b.id} value={b.id}>{b.name} · {POLICY_LABEL[b.gender]}</option>)}
        </select>
      </label>
      <label className="campus-form">
        Floor
        <select className={pick} value={floor ?? NOT_CHOSEN} disabled={!block} onChange={(e) => { setFloor(e.target.value === NOT_CHOSEN ? null : e.target.value); reset("floor"); }}>
          <option value={NOT_CHOSEN}>Choose a floor</option>
          {floors.map((f) => <option key={f || "none"} value={f}>{f ? `Floor ${f}` : "No floor set"}</option>)}
        </select>
      </label>
      <label className="campus-form">
        Room
        <select className={pick} value={roomId} disabled={floor === null} onChange={(e) => { setRoomId(Number(e.target.value) || ""); reset("room"); }}>
          <option value="">Choose a room</option>
          {floorRooms.map((r) => <option key={r.id} value={r.id}>Room {r.number} ({r.beds.filter((x) => x.status === "available").length} free)</option>)}
        </select>
      </label>
      <label className="campus-form">
        Bed
        <select
          className={pick}
          value={bedId}
          disabled={!room}
          onChange={(e) => {
            const id = Number(e.target.value) || "";
            setBedId(id);
            onChange(id && room && block ? { roomId: room.id, bedId: id, blockId: block.id } : null);
          }}
        >
          <option value="">Choose a bed</option>
          {beds.map((b) => <option key={b.id} value={b.id}>{b.bed_code}</option>)}
        </select>
      </label>
    </div>
  );
}
