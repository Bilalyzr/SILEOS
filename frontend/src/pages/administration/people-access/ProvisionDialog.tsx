/** "Invite / Provision User": create an account with a one-time password, or invite an existing account holder. */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { peopleAccessApi } from "@/api/people-access";
import { Button } from "@/components/ui/button";
import { GlassDialog } from "@/components/ui/dialog";
import { CAMPUS_ROLE_LABELS } from "@/config/roles";
import type { ProvisionInput, ProvisionResult } from "@/types/people-access";
import { errorText } from "./shared";

// Super Admin is not provisioned here: assign it with a role change.
const ROLES: [ProvisionInput["role"], string][] = [
  ["admin", CAMPUS_ROLE_LABELS.admin], ["teacher", CAMPUS_ROLE_LABELS.camp_teacher], ["student", CAMPUS_ROLE_LABELS.camp_student],
  ["finance", CAMPUS_ROLE_LABELS.finance], ["warden", CAMPUS_ROLE_LABELS.hostel], ["manager", CAMPUS_ROLE_LABELS.manager],
];
const EMPTY: ProvisionInput = { fullName: "", email: "", role: "teacher", institutionId: 0, department: "", mode: "ACCOUNT" };
const FIELD = "w-full rounded-lg border border-ink-900/10 px-3 py-2 text-sm";

export function ProvisionDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const client = useQueryClient();
  const [form, setForm] = React.useState<ProvisionInput>(EMPTY);
  const [result, setResult] = React.useState<ProvisionResult | null>(null);
  const [error, setError] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const campuses = useQuery({ queryKey: ["people-access", "institutions"], queryFn: peopleAccessApi.institutions, enabled: open });
  const set = (patch: Partial<ProvisionInput>) => setForm((f) => ({ ...f, ...patch }));
  const close = () => { setForm(EMPTY); setResult(null); setError(""); onClose(); };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      setResult(await peopleAccessApi.provision(form));
      await client.invalidateQueries({ queryKey: ["people-access"] });
    } catch (e) {
      setError(errorText(e, "The user could not be added."));
    } finally {
      setPending(false);
    }
  };

  return (
    <GlassDialog open={open} onOpenChange={(o) => (o ? undefined : close())} title="Invite / Provision User">
      {result ? (
        <div className="space-y-3 text-sm">
          {result.temporaryPassword ? (
            <><p>Account created for {result.email}. Hand over this one-time password now; it is not shown again.</p>
              <p className="rounded-lg bg-limestone-100 px-3 py-2 font-mono">{result.temporaryPassword}</p></>
          ) : <p>Invitation recorded for {result.email}. No email is sent: they accept it from their account inbox within 7 days.</p>}
          <Button type="button" onClick={close}>Done</Button>
        </div>
      ) : (
        <form onSubmit={(e) => void submit(e)} className="space-y-3">
          <select aria-label="Method" className={FIELD} value={form.mode} onChange={(e) => set({ mode: e.target.value as ProvisionInput["mode"] })}>
            <option value="ACCOUNT">Create a new account</option>
            <option value="INVITE">Invite by email address</option>
          </select>
          <input aria-label="Full name" placeholder="Full name" required minLength={2} className={FIELD} value={form.fullName} onChange={(e) => set({ fullName: e.target.value })} />
          <input aria-label="Email" placeholder="Email" type="email" required className={FIELD} value={form.email} onChange={(e) => set({ email: e.target.value })} />
          <select aria-label="Role" className={FIELD} value={form.role} onChange={(e) => set({ role: e.target.value as ProvisionInput["role"] })}>
            {ROLES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <select aria-label="Campus" required className={FIELD} value={form.institutionId || ""} onChange={(e) => set({ institutionId: Number(e.target.value) })}>
            <option value="">Choose campus…</option>
            {(campuses.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input aria-label="Department" placeholder="Department / scope (optional)" className={FIELD} value={form.department} onChange={(e) => set({ department: e.target.value })} />
          {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
          <Button type="submit" disabled={pending}>{form.mode === "ACCOUNT" ? "Create account" : "Send invitation"}</Button>
        </form>
      )}
    </GlassDialog>
  );
}
