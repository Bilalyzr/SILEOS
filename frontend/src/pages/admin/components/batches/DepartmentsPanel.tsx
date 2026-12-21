import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { GlassDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { campusAdmin } from "@/api/campus-admin-domain";
import type { Department } from "@/types/campus-admin";
import { Field, NativeSelect, Section, TextInput, notify } from "../shared/kit";

const BLANK = { code: "", name: "", head_member_id: "", status: "ACTIVE" };

export function DepartmentsPanel({ institutionId }: { institutionId: number }) {
  const qc = useQueryClient();
  const [form, setForm] = React.useState(BLANK);
  const [editing, setEditing] = React.useState<Department | "new" | null>(null);
  const departments = useQuery({ queryKey: ["desk-departments", institutionId], queryFn: () => campusAdmin.departments(institutionId) });
  const staff = useQuery({ queryKey: ["desk-staff", institutionId], queryFn: () => campusAdmin.staff(institutionId) });
  const hod = (id: number | null) => staff.data?.find((s) => s.id === id)?.name ?? "Not assigned";
  const edit = (d: Department | "new") => { setForm(d === "new" ? BLANK : { code: d.code, name: d.name, head_member_id: d.head_member_id ? String(d.head_member_id) : "", status: d.status }); setEditing(d); };
  const save = useMutation({
    mutationFn: () => campusAdmin.saveDepartment(institutionId, { code: form.code.trim(), name: form.name.trim(), head_member_id: form.head_member_id ? Number(form.head_member_id) : null, status: form.status }, editing && editing !== "new" ? editing.id : undefined),
    onSuccess: () => { notify.ok("Department saved"); void qc.invalidateQueries({ queryKey: ["desk-departments", institutionId] }); setEditing(null); },
    onError: notify.fail,
  });
  const columns: DataTableColumn<Department>[] = [
    { key: "code", header: "Code", render: (d) => <span className="font-mono">{d.code}</span> }, { key: "name", header: "Department" },
    { key: "head", header: "Head of department", searchValue: (d) => hod(d.head_member_id), render: (d) => hod(d.head_member_id) },
    { key: "status", header: "Status", render: (d) => <StatusBadge status={d.status === "ACTIVE" ? "active" : "closed"} label={d.status.toLowerCase()} /> },
  ];
  const heads = (staff.data ?? []).filter((s) => s.member_role === "teacher").map((s) => ({ value: String(s.id), label: s.name }));
  return (
    <Section title="Departments" action={<PermissionGate permission="batches.batches.manage"><Button size="sm" onClick={() => edit("new")}>Add department</Button></PermissionGate>}>
      <DataTable<Department> columns={columns} rows={departments.data ?? []} loading={departments.isLoading} rowKey={(d) => d.id} onRowClick={edit} emptyTitle="No departments yet" emptyDescription="Add one to group batches and staff." />
      <GlassDialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} title={editing === "new" ? "Add department" : "Edit department"}
        actions={<><Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button><Button disabled={!form.code.trim() || !form.name.trim() || save.isPending} onClick={() => save.mutate()}>Save</Button></>}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Code"><TextInput value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} /></Field>
          <Field label="Name"><TextInput value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Head of department"><NativeSelect value={form.head_member_id} onChange={(v) => setForm({ ...form, head_member_id: v })} placeholder="Not assigned" options={heads} /></Field>
          <Field label="Status"><NativeSelect value={form.status} onChange={(v) => setForm({ ...form, status: v })} options={[{ value: "ACTIVE", label: "Active" }, { value: "INACTIVE", label: "Inactive" }]} /></Field>
        </div>
      </GlassDialog>
    </Section>
  );
}
