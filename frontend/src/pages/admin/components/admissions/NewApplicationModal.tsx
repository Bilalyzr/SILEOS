import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GlassDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { campusAdmin } from "@/api/campus-admin-domain";
import { Field, NativeSelect, TextInput, notify } from "../shared/kit";

const EMPTY = { full_name: "", email: "", phone: "", program_id: "", intake_id: "" };

export function NewApplicationModal({ institutionId, open, onClose }: { institutionId: number; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = React.useState(EMPTY);
  const programs = useQuery({ queryKey: ["desk-programs", institutionId], queryFn: () => campusAdmin.programs(institutionId), enabled: open });
  const intakes = useQuery({ queryKey: ["desk-intakes", institutionId], queryFn: () => campusAdmin.intakes(institutionId), enabled: open });
  const set = (k: keyof typeof EMPTY) => (v: string) => setForm((f) => ({ ...f, [k]: v, ...(k === "program_id" ? { intake_id: "" } : {}) }));
  const create = useMutation({
    mutationFn: () => campusAdmin.createApplication(institutionId, {
      full_name: form.full_name.trim(), email: form.email.trim(), phone: form.phone.trim(),
      program_id: Number(form.program_id), intake_id: Number(form.intake_id),
    }),
    onSuccess: () => {
      notify.ok("Application added");
      void qc.invalidateQueries({ queryKey: ["desk-applications", institutionId] });
      setForm(EMPTY);
      onClose();
    },
    onError: notify.fail,
  });
  const openIntakes = (intakes.data ?? []).filter((i) => String(i.program_id) === form.program_id && i.status === "open");
  const ready = form.full_name.trim().length >= 2 && form.email.includes("@") && form.program_id && form.intake_id;
  return (
    <GlassDialog
      open={open} onOpenChange={(o) => !o && onClose()} title="New application" description="Applicants start at Applied; the checklist and score follow in the drawer."
      actions={<>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button disabled={!ready || create.isPending} onClick={() => create.mutate()}>{create.isPending ? "Saving…" : "Add application"}</Button>
      </>}
    >
      <div className="space-y-3">
        <Field label="Applicant name"><TextInput value={form.full_name} onChange={(e) => set("full_name")(e.target.value)} /></Field>
        <Field label="Email"><TextInput type="email" value={form.email} onChange={(e) => set("email")(e.target.value)} /></Field>
        <Field label="Phone" hint="With country code, e.g. +919876543210 (optional)"><TextInput value={form.phone} onChange={(e) => set("phone")(e.target.value)} /></Field>
        <Field label="Program">
          <NativeSelect value={form.program_id} onChange={set("program_id")} placeholder="Select a program" options={(programs.data ?? []).map((p) => ({ value: String(p.id), label: `${p.name} (${p.code})` }))} />
        </Field>
        <Field label="Intake" hint={form.program_id && openIntakes.length === 0 ? "This program has no open intake." : undefined}>
          <NativeSelect value={form.intake_id} onChange={set("intake_id")} placeholder="Select an intake" disabled={!form.program_id} options={openIntakes.map((i) => ({ value: String(i.id), label: `${i.name} · ${i.academic_year}` }))} />
        </Field>
      </div>
    </GlassDialog>
  );
}
