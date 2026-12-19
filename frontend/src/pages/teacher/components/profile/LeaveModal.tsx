/** "Apply Leave" modal: type, dates, note and a substitute per affected class. */
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GlassDialog } from "@/components/ui/dialog";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { Field, SelectBox } from "../courses/Fields";
import { applyLeave, fetchSlots, keys } from "./profile-api";
import { fmtSlot, todayIso } from "./profile-helpers";
import type { LeaveType } from "./profile-types";

interface Props { iid: number; open: boolean; types: readonly LeaveType[]; onClose: () => void }
const BLANK = { typeId: "", from: "", to: "", note: "" };

export function LeaveModal({ iid, open, types, onClose }: Props) {
  const client = useQueryClient();
  const [form, setForm] = useState(BLANK);
  const [subs, setSubs] = useState<Record<number, string>>({});
  const [touched, setTouched] = useState(false);
  useEffect(() => { if (open) { setForm(BLANK); setSubs({}); setTouched(false); } }, [open]);

  const datesOk = Boolean(form.from && form.to && form.to >= form.from);
  const slots = useQuery({ queryKey: keys.slots(iid, form.from, form.to), queryFn: () => fetchSlots(iid, form.from, form.to), enabled: open && datesOk });
  const errors = {
    type: form.typeId ? "" : "Choose a leave type",
    dates: !form.from || !form.to ? "Choose from and to dates" : form.to < form.from ? "The end date is before the start date" : "",
    note: form.note.trim() ? "" : "Add a short reason",
  };
  const invalid = Object.values(errors).some(Boolean);
  const set = (k: keyof typeof BLANK, v: string) => { setForm((f) => ({ ...f, [k]: v })); setSubs({}); };

  const save = useMutation({
    mutationFn: () => applyLeave(iid, {
      type_id: Number(form.typeId), starts_on: form.from, ends_on: form.to, note: form.note.trim(),
      handovers: Object.entries(subs).filter(([, m]) => m).map(([event, m]) => ({ event_id: Number(event), member_id: Number(m) })),
    }),
    onSuccess: () => { void client.invalidateQueries({ queryKey: keys.leave(iid) }); void client.invalidateQueries({ queryKey: keys.balances(iid) }); onClose(); },
  });

  return (
    <GlassDialog open={open} onOpenChange={(o) => (!o && !save.isPending ? onClose() : undefined)} title="Apply for leave" size="lg">
      <form className="space-y-3" noValidate onSubmit={(e) => { e.preventDefault(); setTouched(true); if (!invalid) save.mutate(); }}>
        <Field label="Leave type" error={touched ? errors.type : ""}>
          <SelectBox value={form.typeId} placeholder="Select a type" onChange={(e) => set("typeId", e.target.value)} options={types.map((t) => ({ value: t.id, label: t.name }))} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From"><Input type="date" value={form.from} min={todayIso()} onChange={(e) => set("from", e.target.value)} /></Field>
          <Field label="To"><Input type="date" value={form.to} min={form.from || todayIso()} onChange={(e) => set("to", e.target.value)} /></Field>
        </div>
        {(touched || (form.from && form.to)) && errors.dates ? <p role="alert" className="text-xs text-rose-600">{errors.dates}</p> : null}
        <Field label="Reason" error={touched ? errors.note : ""}><Input value={form.note} maxLength={500} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} /></Field>
        {datesOk ? (
          <section aria-label="Affected classes" className="space-y-2">
            <h3 className="text-sm font-semibold text-ink-900">Classes you would miss</h3>
            {slots.isLoading ? <p className="text-sm text-ink-500">Finding your classes…</p> : null}
            {slots.isError ? <p role="alert" className="text-sm text-rose-600">{errorMessage(slots.error, "Could not load your classes.")}</p> : null}
            {slots.data && !slots.data.length ? <p className="text-sm text-ink-600">No classes in this period.</p> : null}
            <ul className="max-h-56 space-y-2 overflow-y-auto">
              {(slots.data ?? []).map((s) => (
                <li key={s.event_id} className="flex flex-wrap items-center gap-2 rounded-lg border border-ink-900/10 bg-white px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1"><span className="block font-medium tabular-nums text-ink-900">{fmtSlot(s)}</span><span className="text-ink-600">{s.title} · {s.batch_name}</span></span>
                  <div className="w-52">
                    <SelectBox aria-label={`Substitute for ${s.title} ${fmtSlot(s)}`} value={subs[s.event_id] ?? ""} placeholder="No substitute yet"
                      onChange={(e) => setSubs((m) => ({ ...m, [s.event_id]: e.target.value }))} options={s.candidates.map((c) => ({ value: c.member_id, label: c.name }))} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {save.isError ? <p role="alert" className="text-sm text-rose-600">{errorMessage(save.error, "Could not submit your leave request.")}</p> : null}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Cancel</Button>
          <Button type="submit" disabled={save.isPending}>{save.isPending ? "Submitting…" : "Submit leave request"}</Button>
        </div>
      </form>
    </GlassDialog>
  );
}
