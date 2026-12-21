import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { GlassDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { campusAcademics } from "@/api/campus-admin-academics";
import type { Term } from "@/types/campus-academics";
import { Field, Section, TextInput, notify } from "../shared/kit";

const BLANK = { name: "", starts_on: "", ends_on: "" };

export function TermsPanel({ institutionId, terms }: { institutionId: number; terms: readonly Term[] }) {
  const qc = useQueryClient();
  const [editing, setEditing] = React.useState<Term | "new" | null>(null);
  const [form, setForm] = React.useState(BLANK);
  const open = (t: Term | "new") => { setForm(t === "new" ? BLANK : { name: t.name, starts_on: t.starts_on, ends_on: t.ends_on }); setEditing(t); };
  const save = useMutation({
    mutationFn: () => campusAcademics.saveTerm(institutionId, form, editing && editing !== "new" ? editing.id : undefined),
    onSuccess: () => { notify.ok("Term saved"); void qc.invalidateQueries({ queryKey: ["desk-calendar", institutionId] }); setEditing(null); },
    onError: notify.fail,
  });
  const columns: DataTableColumn<Term>[] = [{ key: "name", header: "Term" }, { key: "starts_on", header: "Starts" }, { key: "ends_on", header: "Ends" }];
  return (
    <Section title="Terms" action={<PermissionGate permission="academics.calendar.manage"><Button size="sm" onClick={() => open("new")}>Add term</Button></PermissionGate>}>
      <DataTable<Term> columns={columns} rows={terms} rowKey={(t) => t.id} onRowClick={open} emptyTitle="No terms yet" emptyDescription="Terms give exams and results their period." />
      <GlassDialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} title={editing === "new" ? "Add term" : "Edit term"}
        actions={<><Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button><Button disabled={!form.name.trim() || !form.starts_on || !form.ends_on || save.isPending} onClick={() => save.mutate()}>Save term</Button></>}>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><Field label="Name"><TextInput value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field></div>
          <Field label="Starts"><TextInput type="date" value={form.starts_on} onChange={(e) => setForm({ ...form, starts_on: e.target.value })} /></Field>
          <Field label="Ends"><TextInput type="date" value={form.ends_on} onChange={(e) => setForm({ ...form, ends_on: e.target.value })} /></Field>
        </div>
      </GlassDialog>
    </Section>
  );
}
