/** "Book Slot" modal: room, date, start/end, purpose, with live conflict validation. */
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GlassDialog } from "@/components/ui/dialog";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { Field, SelectBox } from "../courses/Fields";
import { createBooking, keys } from "./resources-api";
import { buildWindow, formatRange, todayIso } from "./resources-helpers";
import { ROOM_KIND_LABELS, type Room } from "./resources-types";
import { useSlotCheck } from "./useSlotCheck";

interface Props { iid: number; open: boolean; rooms: readonly Room[]; roomId: number | null; day: string; onClose: () => void }

export function BookingModal({ iid, open, rooms, roomId, day, onClose }: Props) {
  const client = useQueryClient();
  const [form, setForm] = useState({ room: "", date: todayIso(), start: "", end: "", purpose: "" });
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (open) { setForm({ room: roomId ? String(roomId) : "", date: day || todayIso(), start: "", end: "", purpose: "" }); setTouched(false); }
  }, [open, roomId, day]);

  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const { window: win, error: windowError } = buildWindow(form.date, form.start, form.end);
  const slot = useSlotCheck(iid, form.room ? Number(form.room) : null, win, open);
  const errors = { room: form.room ? "" : "Choose a room", purpose: form.purpose.trim() ? "" : "Enter a purpose", time: windowError || (form.start && form.end ? "" : "Choose a start and end time") };
  const blocked = Object.values(errors).some(Boolean) || slot.checking || slot.available !== true;

  const save = useMutation({
    mutationFn: () => createBooking(iid, { room_id: Number(form.room), starts_at: win!.startsAt, ends_at: win!.endsAt, purpose: form.purpose.trim() }),
    onSuccess: () => { void client.invalidateQueries({ queryKey: keys.bookings(iid) }); void client.invalidateQueries({ queryKey: keys.roomsAll(iid) }); onClose(); },
  });

  return (
    <GlassDialog open={open} onOpenChange={(o) => (!o && !save.isPending ? onClose() : undefined)} title="Book a slot" size="md">
      <form className="space-y-3" noValidate onSubmit={(e) => { e.preventDefault(); setTouched(true); if (!blocked) save.mutate(); }}>
        <Field label="Room" error={touched ? errors.room : ""}>
          <SelectBox value={form.room} placeholder="Select a room" onChange={(e) => set("room", e.target.value)}
            options={rooms.map((r) => ({ value: r.id, label: `${r.name} · ${ROOM_KIND_LABELS[r.kind]}` }))} />
        </Field>
        <Field label="Date"><Input type="date" value={form.date} min={todayIso()} onChange={(e) => set("date", e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start time"><Input type="time" value={form.start} onChange={(e) => set("start", e.target.value)} /></Field>
          <Field label="End time"><Input type="time" value={form.end} onChange={(e) => set("end", e.target.value)} /></Field>
        </div>
        {(touched || form.start || form.end) && errors.time ? <p role="alert" className="text-xs text-rose-600">{errors.time}</p> : null}
        <div aria-live="polite" className="text-sm">
          {slot.checking ? <p className="text-ink-500">Checking availability…</p> : null}
          {slot.available === true ? <p className="font-medium text-emerald-700">Slot is free</p> : null}
          {slot.available === false ? (
            <p role="alert" className="text-rose-600">Slot is taken: {slot.conflicts.map((c) => `${formatRange(c)} (${c.status})`).join(", ")}</p>
          ) : null}
          {slot.error ? <p role="alert" className="text-rose-600">{slot.error}</p> : null}
        </div>
        <Field label="Purpose" error={touched ? errors.purpose : ""}><Input value={form.purpose} maxLength={300} onChange={(e) => set("purpose", e.target.value)} /></Field>
        {save.isError ? <p role="alert" className="text-sm text-rose-600">{errorMessage(save.error, "Could not book this slot.")}</p> : null}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Cancel</Button>
          <Button type="submit" disabled={blocked || save.isPending}>{save.isPending ? "Booking…" : "Confirm booking"}</Button>
        </div>
      </form>
    </GlassDialog>
  );
}
