import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { campusAdmin } from "@/api/campus-admin-domain";
import type { StudentProfile } from "@/types/campus-admin";
import { Field, Section, TextInput, inr, notify } from "../shared/kit";

const EMPTY: StudentProfile = { phone: "", guardian_name: "", guardian_relation: "", guardian_phone: "", guardian_verified: false, blood_group: "", medical_notes: "", emergency_contact: "" };

export function StudentDrawer({ institutionId, memberId, onClose }: { institutionId: number; memberId: number | null; onClose: () => void }) {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["desk-student", institutionId, memberId], queryFn: () => campusAdmin.student(institutionId, memberId as number), enabled: memberId !== null });
  const [form, setForm] = React.useState<StudentProfile>(EMPTY);
  React.useEffect(() => { if (query.data) setForm(query.data.profile); }, [query.data]);
  const save = useMutation({
    mutationFn: () => campusAdmin.saveStudentProfile(institutionId, memberId as number, form),
    onSuccess: (d) => { qc.setQueryData(["desk-student", institutionId, memberId], d); notify.ok("Profile saved"); },
    onError: notify.fail,
  });
  const s = query.data;
  const set = (k: keyof StudentProfile) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  return (
    <DetailDrawer open={memberId !== null} onClose={onClose} title={s ? `${s.name}${s.roll_no ? ` · ${s.roll_no}` : ""}` : "Student"}
      footer={s ? <PermissionGate permission="people.members.edit"><Button disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Saving…" : "Save changes"}</Button></PermissionGate> : undefined}>
      {!s ? <p className="text-sm text-ink-500">{query.isError ? "Could not load this student." : "Loading…"}</p> : (
        <div className="space-y-5">
          <Section title="Academic summary">
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <div><dt className="text-ink-500">Batch</dt><dd className="font-medium">{s.batch || "—"}</dd></div>
              <div><dt className="text-ink-500">Attendance (90 days)</dt><dd className="font-medium tabular-nums">{s.academic.attendance_pct}%</dd></div>
              <div><dt className="text-ink-500">Latest result</dt><dd className="font-medium">{s.academic.latest_term ? `${s.academic.latest_term} · SGPA ${s.academic.sgpa.toFixed(2)} · CGPA ${s.academic.cgpa.toFixed(2)}` : "None published"}</dd></div>
              <div><dt className="text-ink-500">Finance</dt><dd><StatusBadge status={s.finance_clearance === "CLEAR" ? "paid" : "overdue"} label={s.finance_clearance === "CLEAR" ? "Clear" : `Dues ${inr(s.total_due)}`} /></dd></div>
            </dl>
          </Section>
          <Section title="Guardian and medical">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Guardian"><TextInput value={form.guardian_name} onChange={set("guardian_name")} /></Field>
              <Field label="Relation"><TextInput value={form.guardian_relation} onChange={set("guardian_relation")} /></Field>
              <Field label="Guardian phone"><TextInput value={form.guardian_phone} onChange={set("guardian_phone")} /></Field>
              <Field label="Emergency contact"><TextInput value={form.emergency_contact} onChange={set("emergency_contact")} /></Field>
              <Field label="Blood group"><TextInput value={form.blood_group} onChange={set("blood_group")} /></Field>
              <Field label="Student phone"><TextInput value={form.phone} onChange={set("phone")} /></Field>
            </div>
            <Field label="Medical notes"><TextInput value={form.medical_notes} onChange={set("medical_notes")} /></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.guardian_verified} onChange={(e) => setForm((f) => ({ ...f, guardian_verified: e.target.checked }))} /> Guardian details verified</label>
          </Section>
          <Section title="Admission documents">
            {s.documents.length === 0 ? <p className="text-sm text-ink-500">No admission documents on file.</p> : (
              <ul className="space-y-1 text-sm">{s.documents.map((d) => <li key={d.label} className="flex justify-between"><span>{d.label}</span><StatusBadge status={d.status} /></li>)}</ul>
            )}
          </Section>
        </div>
      )}
    </DetailDrawer>
  );
}
