/** Publish parent-teacher meeting slots, then mark them held or call them off. */
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { parentDeskService, type NewSlot } from "@/api/parent-desk";
import { CampusOsError, CampusOsLoading, errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import type { PtmSlot } from "@/types/parent";

const FIELD = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2";
const EMPTY = { teacher: "", course_or_role: "", date: "", start_time: "", end_time: "", mode: "IN_PERSON" as NewSlot["mode"], room_or_link: "" };
const TONE: Record<PtmSlot["status"], string> = { AVAILABLE: "approved", BOOKED: "pending", COMPLETED: "done", CANCELLED: "closed" };

function SlotForm({ iid, manages }: { iid: number; manages: boolean }) {
  const client = useQueryClient();
  const teachers = useQuery({ queryKey: ["desk-teachers", iid], queryFn: () => parentDeskService.teachers(iid) });
  const [form, setForm] = useState(EMPTY);
  const teacherId = Number(manages ? form.teacher : teachers.data?.[0]?.user_id);
  const save = useMutation({
    mutationFn: () => {
      const { teacher: _teacher, ...rest } = form;
      return parentDeskService.createSlot(iid, { ...rest, teacher_user_id: teacherId });
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["desk-slots", iid] });
      setForm((f) => ({ ...f, start_time: "", end_time: "" }));
    },
  });
  const set = (key: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };
  return (
    <form onSubmit={submit} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700 sm:grid-cols-3">
      {manages && (
        <label>Teacher
          <select required value={form.teacher} onChange={set("teacher")} className={FIELD}>
            <option value="">Choose a teacher</option>
            {teachers.data?.map((t) => <option key={t.user_id} value={t.user_id}>{t.name}</option>)}
          </select>
        </label>
      )}
      <label>Subject or role<input maxLength={120} value={form.course_or_role} onChange={set("course_or_role")} className={FIELD} /></label>
      <label>Date<input type="date" required value={form.date} onChange={set("date")} className={FIELD} /></label>
      <label>Starts<input type="time" required value={form.start_time} onChange={set("start_time")} className={FIELD} /></label>
      <label>Ends<input type="time" required value={form.end_time} onChange={set("end_time")} className={FIELD} /></label>
      <label>Mode
        <select value={form.mode} onChange={set("mode")} className={FIELD}>
          <option value="IN_PERSON">In person</option>
          <option value="ONLINE">Online</option>
        </select>
      </label>
      <label className="sm:col-span-3">{form.mode === "ONLINE" ? "Meeting link (https)" : "Room"}
        <input required={form.mode === "ONLINE"} maxLength={500} value={form.room_or_link} onChange={set("room_or_link")} className={FIELD} />
      </label>
      {save.isError && <p role="alert" className="text-red-600 sm:col-span-3">{errorMessage(save.error, "Could not publish the slot.")}</p>}
      <div className="sm:col-span-3"><Button type="submit" disabled={save.isPending || !teacherId}>Publish slot</Button></div>
    </form>
  );
}

export function DeskSlots({ iid, manages }: { iid: number; manages: boolean }) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["desk-slots", iid], queryFn: () => parentDeskService.slots(iid) });
  const [cancel, setCancel] = useState<PtmSlot | null>(null);
  const close = useMutation({
    mutationFn: ({ id, status }: { id: number; status: "COMPLETED" | "CANCELLED" }) => parentDeskService.closeSlot(iid, id, status),
    onSuccess: () => void client.invalidateQueries({ queryKey: ["desk-slots", iid] }),
    onSettled: () => setCancel(null),
  });
  return (
    <div className="space-y-4">
      <SlotForm iid={iid} manages={manages} />
      {close.isError && <p role="alert" className="text-sm text-red-600">{errorMessage(close.error, "Could not update the slot.")}</p>}
      {query.isError ? (
        <CampusOsError message="Could not load meeting slots." retry={() => void query.refetch()} />
      ) : !query.data ? (
        <CampusOsLoading label="Loading slots" />
      ) : (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-700">
          {query.data.length === 0 && <li className="py-3 text-slate-500">No slots published yet. Parents can only book what is published here.</li>}
          {query.data.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="min-w-0">
                <p className="font-medium tabular-nums text-[#0F172A]">{s.date} · {s.start_time}–{s.end_time} · {s.teacher_name}</p>
                <p className="text-xs text-slate-500">{[s.course_or_role, s.mode === "ONLINE" ? "Online" : "In person", s.room_or_link, s.agenda && `Agenda: ${s.agenda}`].filter(Boolean).join(" · ")}</p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={TONE[s.status]} label={s.status.toLowerCase()} />
                {s.status === "BOOKED" && <Button size="sm" variant="outline" disabled={close.isPending} onClick={() => close.mutate({ id: s.id, status: "COMPLETED" })}>Mark held</Button>}
                {(s.status === "BOOKED" || s.status === "AVAILABLE") && <Button size="sm" variant="outline" disabled={close.isPending} onClick={() => setCancel(s)}>Cancel slot</Button>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <ConfirmModal open={!!cancel} danger title="Cancel this meeting slot?" confirmLabel="Cancel the slot" cancelLabel="Keep it" pending={close.isPending}
        message={cancel?.status === "BOOKED" ? "A parent has booked this time. No message is sent to them; they see it as cancelled in the portal." : undefined}
        onConfirm={() => cancel && close.mutate({ id: cancel.id, status: "CANCELLED" })} onCancel={() => setCancel(null)} />
    </div>
  );
}
