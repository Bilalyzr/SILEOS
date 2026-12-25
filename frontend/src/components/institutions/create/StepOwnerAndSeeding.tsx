/** Step 4: who runs the institution, and what to set up for them. */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { provisioningApi } from "@/api/provisioning";
import { Check, Field, Heading } from "./Fields";
import type { OwnerMode, StepProps, WizardForm } from "./types";

const MODES: [OwnerMode, string, string][] = [
  ["INVITE_NEW", "Invite new campus admin", "Creates their account"],
  ["LINK_EXISTING", "Link existing user", "A campus admin you already have"],
  ["ASSIGN_SELF", "Assign myself", "You become the owner"],
];

export function StepOwnerAndSeeding({ form, set, errors, config }: StepProps) {
  const [q, setQ] = React.useState("");
  const found = useQuery({ queryKey: ["provisioning", "owners", q], queryFn: () => provisioningApi.ownerCandidates(q), enabled: form.ownerMode === "LINK_EXISTING" && q.trim().length >= 2 });
  const owner = (patch: Partial<WizardForm["owner"]>) => set({ owner: { ...form.owner, ...patch } });
  const seed = (patch: Partial<WizardForm["seed"]>) => set({ seed: { ...form.seed, ...patch } });
  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label="Owner" className="grid gap-2 sm:grid-cols-3">
        {MODES.map(([mode, label, hint]) => (
          <button key={mode} type="button" role="radio" aria-checked={form.ownerMode === mode} onClick={() => set({ ownerMode: mode })}
            className={`rounded-xl border p-3 text-left ${form.ownerMode === mode ? "border-[#EA580C] bg-orange-50" : "border-slate-200"}`}>
            <span className="block text-sm font-semibold text-[#0F172A]">{label}</span>
            <span className="block text-xs text-slate-500">{hint}</span>
          </button>
        ))}
      </div>
      {form.ownerMode === "INVITE_NEW" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Admin name" error={errors.ownerName}><input value={form.owner.name} maxLength={100} onChange={(e) => owner({ name: e.target.value })} /></Field>
          <Field label="Admin email" error={errors.ownerEmail}><input type="email" value={form.owner.email} maxLength={254} onChange={(e) => owner({ email: e.target.value })} /></Field>
          <Field label="Admin phone"><input type="tel" value={form.owner.phone} maxLength={20} onChange={(e) => owner({ phone: e.target.value })} /></Field>
          <Field label="How they get in">
            <select value={form.owner.sendInviteEmail ? "invite" : "password"} onChange={(e) => owner({ sendInviteEmail: e.target.value === "invite" })}>
              <option value="invite">Email a setup link</option><option value="password">Temporary password</option>
            </select>
          </Field>
          {!form.owner.sendInviteEmail ? (
            <Field label="Temporary password" error={errors.tempPassword} hint="Blank generates one, shown once.">
              <input type="password" autoComplete="new-password" value={form.owner.tempPassword} maxLength={72} onChange={(e) => owner({ tempPassword: e.target.value })} />
            </Field>
          ) : !config.emailConfigured ? <p className="text-xs text-amber-700 sm:col-span-2">Email is not configured, so copy the setup link after creating.</p> : null}
        </div>
      ) : form.ownerMode === "LINK_EXISTING" ? (
        <div className="space-y-2">
          <Field label="Search campus admins" error={errors.existing}><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or email" /></Field>
          {form.owner.existing ? <p className="text-sm">Selected: <strong>{form.owner.existing.name}</strong> · {form.owner.existing.email}</p> : null}
          <ul className="divide-y divide-slate-200 text-sm">
            {(found.data ?? []).map((u) => (
              <li key={u.userId} className="flex items-center justify-between gap-2 py-2">
                <span>{u.name} · {u.email}</span>
                <button type="button" className="font-medium text-[#EA580C]" onClick={() => owner({ existing: u })}>Select</button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          You stay the SILEOS platform owner, so daily campus work stays closed to you. Connect a campus admin later under Campus Admins.
        </p>
      )}
      <Heading>Initial setup</Heading>
      <div className="grid gap-2 sm:grid-cols-2">
        <Check label="Default roles" checked disabled onChange={() => {}} hint="Campus roles are built in; nothing to create" />
        <Check label="Fee heads" checked={form.seed.feeHeads && !!form.modules.FINANCE} disabled={!form.modules.FINANCE} onChange={(feeHeads) => seed({ feeHeads })} hint="Tuition, admission, exam, library" />
        <Check label="Academic term" checked={form.seed.sampleTerm} onChange={(sampleTerm) => seed({ sampleTerm })} hint="The first term of the year" />
        <Check label="Welcome email" checked={form.seed.welcomeEmail} disabled={!config.emailConfigured} onChange={(welcomeEmail) => seed({ welcomeEmail })} />
      </div>
    </div>
  );
}
