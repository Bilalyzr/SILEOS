import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GlassDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { campusAdmin } from "@/api/campus-admin-domain";
import type { AdminBatch } from "@/types/campus-admin";
import { Field, NativeSelect, TextInput, notify } from "../shared/kit";

interface Form { name: string; code: string; academic_year: string; program_id: string; department_id: string; max_capacity: string; mentor_member_id: string; status: AdminBatch["status"] }
const BLANK: Form = { name: "", code: "", academic_year: "", program_id: "", department_id: "", max_capacity: "0", mentor_member_id: "", status: "ACTIVE" };
const fromBatch = (b: AdminBatch): Form => ({
  name: b.name, code: b.code, academic_year: b.academic_year, program_id: b.program_id ? String(b.program_id) : "", department_id: b.department_id ? String(b.department_id) : "",
  max_capacity: String(b.max_capacity), mentor_member_id: b.mentor_member_id ? String(b.mentor_member_id) : "", status: b.status,
});
const num = (v: string) => (v ? Number(v) : null);

export function BatchModal({ institutionId, batch, open, onClose }: { institutionId: number; batch: AdminBatch | null; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = React.useState<Form>(BLANK);
  React.useEffect(() => { if (open) setForm(batch ? fromBatch(batch) : BLANK); }, [open, batch]);
  const programs = useQuery({ queryKey: ["desk-programs", institutionId], queryFn: () => campusAdmin.programs(institutionId), enabled: open });
  const departments = useQuery({ queryKey: ["desk-departments", institutionId], queryFn: () => campusAdmin.departments(institutionId), enabled: open });
  const staff = useQuery({ queryKey: ["desk-staff", institutionId], queryFn: () => campusAdmin.staff(institutionId), enabled: open });
  const years = useQuery({ queryKey: ["desk-years", institutionId], queryFn: () => campusAdmin.academicYears(institutionId), enabled: open });
  const set = (k: keyof Form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const save = useMutation({
    mutationFn: () => campusAdmin.saveBatch(institutionId, {
      name: form.name.trim(), code: form.code.trim(), academic_year: form.academic_year, program_id: num(form.program_id), department_id: num(form.department_id),
      max_capacity: Number(form.max_capacity) || 0, mentor_member_id: num(form.mentor_member_id), status: form.status,
    }, batch?.id),
    onSuccess: () => { notify.ok(batch ? "Batch updated" : "Batch created"); void qc.invalidateQueries({ queryKey: ["desk-batches", institutionId] }); onClose(); },
    onError: notify.fail,
  });
  const teachers = (staff.data ?? []).filter((s) => s.member_role === "teacher").map((s) => ({ value: String(s.id), label: s.name }));
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && onClose()} title={batch ? `Edit ${batch.name}` : "Create batch"} size="lg"
      actions={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!form.name.trim() || !form.academic_year || save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Saving…" : "Save batch"}</Button></>}>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Batch name"><TextInput value={form.name} onChange={(e) => set("name")(e.target.value)} /></Field>
        <Field label="Code" hint="Prefix for roll numbers, e.g. CSE"><TextInput value={form.code} onChange={(e) => set("code")(e.target.value.toUpperCase())} /></Field>
        <Field label="Academic year"><NativeSelect value={form.academic_year} onChange={set("academic_year")} placeholder="Select a year" options={(years.data ?? []).map((y) => ({ value: y.label, label: y.label }))} /></Field>
        <Field label="Seat capacity" hint="0 means no limit"><TextInput type="number" min={0} value={form.max_capacity} onChange={(e) => set("max_capacity")(e.target.value)} /></Field>
        <Field label="Program"><NativeSelect value={form.program_id} onChange={set("program_id")} placeholder="None" options={(programs.data ?? []).map((p) => ({ value: String(p.id), label: p.name }))} /></Field>
        <Field label="Department"><NativeSelect value={form.department_id} onChange={set("department_id")} placeholder="None" options={(departments.data ?? []).map((d) => ({ value: String(d.id), label: d.name }))} /></Field>
        <Field label="Class mentor"><NativeSelect value={form.mentor_member_id} onChange={set("mentor_member_id")} placeholder="Not assigned" options={teachers} /></Field>
        <Field label="Status"><NativeSelect value={form.status} onChange={set("status")} options={[{ value: "ACTIVE", label: "Active" }, { value: "PROMOTED", label: "Promoted" }, { value: "ARCHIVED", label: "Archived" }]} /></Field>
      </div>
    </GlassDialog>
  );
}
