import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { GlassDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { campusAdmin } from "@/api/campus-admin-domain";
import type { ProgramRow } from "@/types/campus-admin";
import { Field, NativeSelect, Section, TextInput, notify } from "../shared/kit";

const LEVELS = ["school", "undergraduate", "postgraduate", "diploma", "certificate", "other"].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }));
const BLANK = { name: "", code: "", level: "other", department: "", duration_months: "12", status: "draft" };

export function ProgramsPanel({ institutionId }: { institutionId: number }) {
  const qc = useQueryClient();
  const [form, setForm] = React.useState(BLANK);
  const [editing, setEditing] = React.useState<ProgramRow | "new" | null>(null);
  const query = useQuery({ queryKey: ["desk-programs", institutionId], queryFn: () => campusAdmin.programs(institutionId) });
  const edit = (p: ProgramRow | "new") => { setForm(p === "new" ? BLANK : { name: p.name, code: p.code, level: p.level, department: p.department, duration_months: String(p.duration_months), status: p.status }); setEditing(p); };
  const save = useMutation({
    mutationFn: () => campusAdmin.saveProgram(institutionId, { ...form, name: form.name.trim(), duration_months: Number(form.duration_months) }, editing && editing !== "new" ? editing.id : undefined),
    onSuccess: () => { notify.ok("Program saved"); void qc.invalidateQueries({ queryKey: ["desk-programs", institutionId] }); setEditing(null); },
    onError: notify.fail,
  });
  const columns: DataTableColumn<ProgramRow>[] = [
    { key: "code", header: "Code", render: (p) => <span className="font-mono">{p.code}</span> }, { key: "name", header: "Program or grade" },
    { key: "level", header: "Level", render: (p) => p.level }, { key: "duration_months", header: "Duration", render: (p) => <span className="tabular-nums">{p.duration_months} months</span> },
    { key: "status", header: "Status", render: (p) => <StatusBadge status={p.status === "active" ? "active" : p.status === "archived" ? "closed" : "draft"} label={p.status} /> },
  ];
  return (
    <Section title="Programs and grades" action={<PermissionGate permission="batches.batches.manage"><Button size="sm" onClick={() => edit("new")}>Add program</Button></PermissionGate>}>
      <DataTable<ProgramRow> columns={columns} rows={query.data ?? []} loading={query.isLoading} rowKey={(p) => p.id} onRowClick={edit} emptyTitle="No programs yet" emptyDescription="Programs are what applicants apply to." />
      <GlassDialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} title={editing === "new" ? "Add program" : "Edit program"}
        actions={<><Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button><Button disabled={form.name.trim().length < 2 || form.code.trim().length < 2 || save.isPending} onClick={() => save.mutate()}>Save</Button></>}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Name"><TextInput value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Code"><TextInput value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></Field>
          <Field label="Level"><NativeSelect value={form.level} onChange={(v) => setForm({ ...form, level: v })} options={LEVELS} /></Field>
          <Field label="Duration (months)"><TextInput type="number" min={1} value={form.duration_months} onChange={(e) => setForm({ ...form, duration_months: e.target.value })} /></Field>
          <Field label="Department"><TextInput value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} /></Field>
          <Field label="Status"><NativeSelect value={form.status} onChange={(v) => setForm({ ...form, status: v })} options={[{ value: "draft", label: "Draft" }, { value: "active", label: "Active" }, { value: "archived", label: "Archived" }]} /></Field>
        </div>
      </GlassDialog>
    </Section>
  );
}
