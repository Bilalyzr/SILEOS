import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { GlassDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { campusAdmin } from "@/api/campus-admin-domain";
import type { AcademicYear } from "@/types/campus-admin";
import { Field, Section, TextInput, notify } from "../shared/kit";

const BLANK = { label: "", start_date: "", end_date: "", is_active: false, min_attendance_pct: "75", approval_expense_limit: "10000" };

export function YearsPanel({ institutionId }: { institutionId: number }) {
  const qc = useQueryClient();
  const [form, setForm] = React.useState(BLANK);
  const [editing, setEditing] = React.useState<AcademicYear | "new" | null>(null);
  const query = useQuery({ queryKey: ["desk-years", institutionId], queryFn: () => campusAdmin.academicYears(institutionId) });
  const edit = (y: AcademicYear | "new") => {
    setForm(y === "new" ? BLANK : { label: y.label, start_date: y.start_date, end_date: y.end_date, is_active: y.is_active, min_attendance_pct: String(y.min_attendance_pct), approval_expense_limit: String(y.approval_expense_limit) });
    setEditing(y);
  };
  const save = useMutation({
    mutationFn: () => campusAdmin.saveYear(institutionId, { ...form, min_attendance_pct: Number(form.min_attendance_pct), approval_expense_limit: Number(form.approval_expense_limit) }, editing && editing !== "new" ? editing.id : undefined),
    onSuccess: () => { notify.ok("Academic year saved"); void qc.invalidateQueries({ queryKey: ["desk-years", institutionId] }); setEditing(null); },
    onError: notify.fail,
  });
  const set = (k: keyof typeof BLANK) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const columns: DataTableColumn<AcademicYear>[] = [
    { key: "label", header: "Academic year" }, { key: "start_date", header: "Starts" }, { key: "end_date", header: "Ends" },
    { key: "min_attendance_pct", header: "Min attendance", render: (y) => <span className="tabular-nums">{y.min_attendance_pct}%</span> },
    { key: "is_active", header: "Status", render: (y) => <StatusBadge status={y.is_active ? "active" : "closed"} label={y.is_active ? "Current" : "Past or future"} /> },
  ];
  return (
    <Section title="Academic years and terms" action={<PermissionGate permission="batches.batches.manage"><Button size="sm" onClick={() => edit("new")}>Add year</Button></PermissionGate>}>
      <DataTable<AcademicYear> columns={columns} rows={query.data ?? []} loading={query.isLoading} rowKey={(y) => y.id} onRowClick={edit} emptyTitle="No academic year yet" emptyDescription="Add the current year to set the attendance rule." />
      <GlassDialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} title={editing === "new" ? "Add academic year" : "Edit academic year"}
        actions={<><Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button><Button disabled={!form.label || !form.start_date || !form.end_date || save.isPending} onClick={() => save.mutate()}>Save</Button></>}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Label"><TextInput value={form.label} placeholder="2026-27" onChange={set("label")} /></Field>
          <Field label="Minimum attendance %"><TextInput type="number" min={0} max={100} value={form.min_attendance_pct} onChange={set("min_attendance_pct")} /></Field>
          <Field label="Starts"><TextInput type="date" value={form.start_date} onChange={set("start_date")} /></Field>
          <Field label="Ends"><TextInput type="date" value={form.end_date} onChange={set("end_date")} /></Field>
          <Field label="Expense approval limit"><TextInput type="number" min={0} value={form.approval_expense_limit} onChange={set("approval_expense_limit")} /></Field>
          <label className="mt-6 flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))} /> Current year (only one at a time)</label>
        </div>
      </GlassDialog>
    </Section>
  );
}
