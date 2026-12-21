import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GlassDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { campusAdmin } from "@/api/campus-admin-domain";
import { Field, NativeSelect, TextInput, notify } from "../shared/kit";

const ROLE_LABEL: Record<string, string> = { admin: "Camp-Admin", manager: "Manager", teacher: "Teacher", finance: "Finance", warden: "Hostel Warden", transport: "Transport" };
const BLANK = { full_name: "", email: "", role: "teacher", department_id: "", designation: "", emp_code: "", staff_type: "TEACHING", max_weekly_hours: "0" };

/** Onboard a staff login. The role list comes from the server for this login, and never contains a Superadmin. */
export function AddStaffModal({ institutionId, open, onClose }: { institutionId: number; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = React.useState(BLANK);
  const [password, setPassword] = React.useState<string | null>(null);
  const roles = useQuery({ queryKey: ["desk-staff-roles", institutionId], queryFn: () => campusAdmin.staffRoles(institutionId), enabled: open });
  const departments = useQuery({ queryKey: ["desk-departments", institutionId], queryFn: () => campusAdmin.departments(institutionId), enabled: open });
  const set = (k: keyof typeof BLANK) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const create = useMutation({
    mutationFn: () => campusAdmin.addStaff(institutionId, {
      full_name: form.full_name.trim(), email: form.email.trim(), role: form.role,
      profile: { emp_code: form.emp_code.trim(), designation: form.designation.trim(), department_id: form.department_id ? Number(form.department_id) : null, staff_type: form.staff_type, role_key: form.role, max_weekly_hours: Number(form.max_weekly_hours) || 0 },
    }),
    onSuccess: (r) => { setPassword(r.temporary_password); notify.ok("Staff account created"); void qc.invalidateQueries({ queryKey: ["desk-staff", institutionId] }); },
    onError: notify.fail,
  });
  const close = () => { setForm(BLANK); setPassword(null); onClose(); };
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && close()} title={password ? "Account created" : "Add staff"}
      actions={password ? <Button onClick={close}>Done</Button> : <><Button variant="outline" onClick={close}>Cancel</Button>
        <Button disabled={form.full_name.trim().length < 2 || !form.email.includes("@") || create.isPending} onClick={() => create.mutate()}>{create.isPending ? "Creating…" : "Create account"}</Button></>}>
      {password ? (
        <p className="rounded-md bg-amber-50 p-3 text-sm">One-time password for <b>{form.email}</b>: <code className="font-mono">{password}</code>. Hand it over now; it is not shown again.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Full name"><TextInput value={form.full_name} onChange={(e) => set("full_name")(e.target.value)} /></Field>
          <Field label="Email"><TextInput type="email" value={form.email} onChange={(e) => set("email")(e.target.value)} /></Field>
          <Field label="Operational role"><NativeSelect value={form.role} onChange={set("role")} options={(roles.data ?? []).map((r) => ({ value: r, label: ROLE_LABEL[r] ?? r }))} /></Field>
          <Field label="Staff type"><NativeSelect value={form.staff_type} onChange={set("staff_type")} options={[{ value: "TEACHING", label: "Teaching" }, { value: "NON_TEACHING", label: "Non-teaching" }]} /></Field>
          <Field label="Department"><NativeSelect value={form.department_id} onChange={set("department_id")} placeholder="None" options={(departments.data ?? []).map((d) => ({ value: String(d.id), label: d.name }))} /></Field>
          <Field label="Designation"><TextInput value={form.designation} onChange={(e) => set("designation")(e.target.value)} /></Field>
          <Field label="Employee code"><TextInput value={form.emp_code} onChange={(e) => set("emp_code")(e.target.value)} /></Field>
          <Field label="Max weekly hours" hint="0 means no cap"><TextInput type="number" min={0} max={80} value={form.max_weekly_hours} onChange={(e) => set("max_weekly_hours")(e.target.value)} /></Field>
        </div>
      )}
    </GlassDialog>
  );
}
