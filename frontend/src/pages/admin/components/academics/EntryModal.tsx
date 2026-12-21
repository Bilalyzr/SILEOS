import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { GlassDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { campusAcademics } from "@/api/campus-admin-academics";
import { Field, NativeSelect, TextInput, notify } from "../shared/kit";

const KINDS = [{ value: "holiday", label: "Holiday" }, { value: "exam", label: "Exam window" }, { value: "event", label: "Campus event" }];
const BLANK = { title: "", kind: "holiday", starts_on: "", ends_on: "", description: "" };

export function EntryModal({ institutionId, open, onClose }: { institutionId: number; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = React.useState(BLANK);
  React.useEffect(() => { if (open) setForm(BLANK); }, [open]);
  const set = (k: keyof typeof BLANK) => (v: string) => setForm((f) => ({ ...f, [k]: v, ...(k === "starts_on" && !f.ends_on ? { ends_on: v } : {}) }));
  const add = useMutation({
    mutationFn: () => campusAcademics.addEntry(institutionId, form),
    onSuccess: () => { notify.ok("Added to the calendar for teachers and students"); void qc.invalidateQueries({ queryKey: ["desk-calendar", institutionId] }); onClose(); },
    onError: notify.fail,
  });
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && onClose()} title="Add calendar entry" description="Appears on every teacher's and student's calendar."
      actions={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={form.title.trim().length < 2 || !form.starts_on || !form.ends_on || add.isPending} onClick={() => add.mutate()}>{add.isPending ? "Adding…" : "Add entry"}</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Title"><TextInput value={form.title} onChange={(e) => set("title")(e.target.value)} /></Field>
        <Field label="Type"><NativeSelect value={form.kind} onChange={set("kind")} options={KINDS} /></Field>
        <Field label="From"><TextInput type="date" value={form.starts_on} onChange={(e) => set("starts_on")(e.target.value)} /></Field>
        <Field label="To"><TextInput type="date" value={form.ends_on} onChange={(e) => set("ends_on")(e.target.value)} /></Field>
        <div className="col-span-2"><Field label="Note"><TextInput value={form.description} onChange={(e) => set("description")(e.target.value)} /></Field></div>
      </div>
    </GlassDialog>
  );
}
