import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { GlassDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { campusAcademics } from "@/api/campus-admin-academics";
import { Field, TextInput, notify } from "../shared/kit";

const BLANK = { name: "", academic_year: "", term_label: "", starts_on: "", ends_on: "" };

/** New exam cycles start as Draft. They move one step at a time; Published only happens through Publish Exam Results. */
export function CycleModal({ institutionId, open, onClose }: { institutionId: number; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = React.useState(BLANK);
  React.useEffect(() => { if (open) setForm(BLANK); }, [open]);
  const set = (k: keyof typeof BLANK) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const create = useMutation({
    mutationFn: () => campusAcademics.saveCycle(institutionId, { ...form, status: "DRAFT" }),
    onSuccess: () => { notify.ok("Exam cycle created"); void qc.invalidateQueries({ queryKey: ["desk-cycles", institutionId] }); onClose(); },
    onError: notify.fail,
  });
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && onClose()} title="Create exam cycle"
      actions={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!form.name.trim() || !form.academic_year.trim() || !form.starts_on || !form.ends_on || create.isPending} onClick={() => create.mutate()}>{create.isPending ? "Creating…" : "Create cycle"}</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Name"><TextInput value={form.name} placeholder="Mid-semester" onChange={set("name")} /></Field>
        <Field label="Academic year"><TextInput value={form.academic_year} placeholder="2026-27" onChange={set("academic_year")} /></Field>
        <Field label="Term label" hint="Shown on report cards"><TextInput value={form.term_label} placeholder="Sem 1" onChange={set("term_label")} /></Field>
        <div />
        <Field label="Starts"><TextInput type="date" value={form.starts_on} onChange={set("starts_on")} /></Field>
        <Field label="Ends"><TextInput type="date" value={form.ends_on} onChange={set("ends_on")} /></Field>
      </div>
    </GlassDialog>
  );
}
