/** Teacher, then a free slot, then an agenda. The server settles who gets a slot. */
import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { parentService } from "@/api/parent";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { Button } from "@/components/ui/button";
import type { ParentChild, ParentContact } from "@/types/parent";
import { childKey } from "../context/ParentChildContext";
import { day, Loaded, Note, useChildQuery } from "./parts";

const FIELD = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2";

export function BookSlot({ child, contacts }: { child: ParentChild; contacts: (s: number, i?: number) => Promise<ParentContact[]> }) {
  const client = useQueryClient();
  const people = useChildQuery(child, "contacts", contacts);
  const slots = useChildQuery(child, "ptm-slots", parentService.ptmSlots);
  const [teacher, setTeacher] = useState("");
  const [slot, setSlot] = useState<number | null>(null);
  const [agenda, setAgenda] = useState("");
  const book = useMutation({
    mutationFn: (id: number) => parentService.bookPtm(child.student_id, id, agenda, child.institution_id),
    onSuccess: () => { setSlot(null); setAgenda(""); },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ["parent-child", childKey(child), "ptm-slots"] });
      void client.invalidateQueries({ queryKey: ["parent-ptm-bookings"] });
    },
  });
  const submit = (e: FormEvent) => { e.preventDefault(); if (slot) book.mutate(slot); };
  return (
    <section aria-label="Book PTM Slot" className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
      <h3 className="font-semibold text-[#0F172A]">Book PTM Slot</h3>
      <Loaded query={people}>
        {(list) => {
          const teachers = list.filter((p) => p.role === "TEACHER");
          if (teachers.length === 0) return <Note>No class mentor or subject teacher is assigned yet.</Note>;
          return (
            <form onSubmit={submit} className="mt-2 space-y-3">
              <label className="block">Teacher
                <select required value={teacher} onChange={(e) => { setTeacher(e.target.value); setSlot(null); }} className={FIELD}>
                  <option value="">Choose a teacher</option>
                  {teachers.map((t) => <option key={t.user_id} value={t.user_id}>{t.name} · {t.title}</option>)}
                </select>
              </label>
              {teacher && (
                <Loaded query={slots}>
                  {(all) => {
                    const free = all.filter((s) => String(s.teacher_id) === teacher);
                    if (free.length === 0) return <p className="text-slate-500">This teacher has no free slots right now.</p>;
                    return (
                      <fieldset className="grid gap-2 sm:grid-cols-2">
                        <legend className="mb-1">Date and time</legend>
                        {free.map((s) => (
                          <label key={s.id} className="flex items-center gap-2 rounded-lg border border-slate-200 p-2 tabular-nums">
                            <input type="radio" name="slot" checked={slot === s.id} onChange={() => setSlot(s.id)} />
                            {day(s.date, "EEE, d MMM")} · {s.start_time}–{s.end_time} · {s.mode === "ONLINE" ? "Online (link after booking)" : `In person · ${s.room_or_link || "room to be told"}`}
                          </label>
                        ))}
                      </fieldset>
                    );
                  }}
                </Loaded>
              )}
              <label className="block">What would you like to discuss?
                <textarea value={agenda} maxLength={500} rows={2} onChange={(e) => setAgenda(e.target.value)} className={FIELD} />
              </label>
              {book.isError && <p role="alert" className="text-red-600">{errorMessage(book.error, "Could not book that slot.")}</p>}
              {book.isSuccess && <p role="status" className="text-emerald-700">Booked. It is listed below with the room or link.</p>}
              <Button type="submit" disabled={!slot || book.isPending}>{book.isPending ? "Booking…" : "Confirm booking"}</Button>
            </form>
          );
        }}
      </Loaded>
    </section>
  );
}
