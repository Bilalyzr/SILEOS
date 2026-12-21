import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { GlassDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { campusOps } from "@/api/campus-admin-ops";
import type { Room } from "@/types/campus-ops";
import { Field, NativeSelect, TextInput, notify } from "../shared/kit";

const KINDS = [{ value: "LAB", label: "Lab" }, { value: "SMART_CLASSROOM", label: "Smart classroom" }, { value: "SEMINAR_HALL", label: "Seminar hall" }];
const BLANK = { name: "", kind: "LAB", capacity: "40", needs_approval: false, active: true };

export function RoomModal({ institutionId, room, open, onClose }: { institutionId: number; room: Room | null; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = React.useState(BLANK);
  React.useEffect(() => { if (open) setForm(room ? { name: room.name, kind: room.kind, capacity: String(room.capacity), needs_approval: room.needs_approval, active: room.active } : BLANK); }, [open, room]);
  const save = useMutation({
    mutationFn: () => campusOps.saveRoom(institutionId, { ...form, name: form.name.trim(), capacity: Number(form.capacity) || 0 }, room?.id),
    onSuccess: () => { notify.ok("Room saved. Teachers see it on their Resources page"); void qc.invalidateQueries({ queryKey: ["desk-rooms", institutionId] }); onClose(); },
    onError: notify.fail,
  });
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && onClose()} title={room ? `Edit ${room.name}` : "Add room"}
      actions={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!form.name.trim() || save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Saving…" : "Save room"}</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Name"><TextInput value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Type"><NativeSelect value={form.kind} onChange={(v) => setForm({ ...form, kind: v })} options={KINDS} /></Field>
        <Field label="Capacity"><TextInput type="number" min={0} value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} /></Field>
        <div className="space-y-2 pt-6 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.needs_approval} onChange={(e) => setForm({ ...form, needs_approval: e.target.checked })} /> Bookings need approval</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> Open for booking</label>
        </div>
      </div>
    </GlassDialog>
  );
}
