import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type AcType, type HostelBlock, type HostelRoom, type RoomType } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { GlassDialog } from "@/components/ui/dialog";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { roomsPayload } from "../hostel-helpers";

/** Add a room to a block, or edit one. The save sends the whole room list, so nothing else changes. */
export function RoomFormModal({ iid, block, room, open, onClose, onSaved }: { iid: number; block: HostelBlock; room: HostelRoom | null; open: boolean; onClose: () => void; onSaved: () => void }) {
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: (form: FormData) => {
      const fields = {
        floor: String(form.get("floor") || "").trim(),
        room_type: String(form.get("type")) as RoomType,
        capacity: Number(form.get("capacity")),
        ac_type: String(form.get("ac")) as AcType,
        amenities: String(form.get("amenities") || "").split(",").map((a) => a.trim()).filter(Boolean),
        active: room ? form.get("active") === "on" : true,
      };
      const number = String(form.get("number") || "").trim();
      const payload = room
        ? roomsPayload(block, { edit: { roomId: room.id, patch: fields } })
        : roomsPayload(block, { add: { number, ...fields } });
      return hostelApi.saveRooms(iid, block.id, payload);
    },
    onSuccess: () => {
      toast.success(room ? "Room saved" : "Room added");
      setError("");
      onSaved();
    },
    onError: (cause) => setError(errorMessage(cause, "The room could not be saved.")),
  });
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && onClose()} title={room ? `Edit room ${room.number}` : `Add room to ${block.name}`}>
      <form
        key={room?.id ?? "new"}
        className="campus-form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(new FormData(e.currentTarget));
        }}
      >
        {error && <p role="alert" className="campus-error">{error}</p>}
        <label className="campus-form">Room number<input className="campus-select" name="number" required maxLength={20} defaultValue={room?.number ?? ""} readOnly={!!room} /></label>
        <label className="campus-form">Floor<input className="campus-select" name="floor" maxLength={20} defaultValue={room?.floor ?? ""} placeholder="1" /></label>
        <label className="campus-form">
          Type
          <select className="campus-select" name="type" defaultValue={room?.room_type ?? "double"}>
            <option value="single">Single</option><option value="double">Double</option><option value="triple">Triple</option><option value="dormitory">Dormitory</option>
          </select>
        </label>
        <label className="campus-form">Beds<input className="campus-select" name="capacity" type="number" min={Math.max(1, room?.occupied ?? 1)} max={20} defaultValue={room?.capacity ?? 2} required /></label>
        <label className="campus-form">
          Air conditioning
          <select className="campus-select" name="ac" defaultValue={room?.ac_type ?? "non_ac"}><option value="non_ac">Non-AC</option><option value="ac">AC</option></select>
        </label>
        <label className="campus-form">Amenities (comma separated)<input className="campus-select" name="amenities" defaultValue={room?.amenities.join(", ") ?? ""} placeholder="wifi, fan, attached bath" /></label>
        {room && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={room.active} /> Room is open for allocation</label>}
        <div className="campus-form-actions flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : room ? "Save room" : "Add room"}</Button>
        </div>
      </form>
    </GlassDialog>
  );
}
