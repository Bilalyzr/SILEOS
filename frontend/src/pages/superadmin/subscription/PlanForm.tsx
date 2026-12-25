/** Tier, cycle, status, dates, price and exact seat quotas. Suspending asks first. */
import * as React from "react";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import type { Subscription, SubscriptionInput } from "@/types/subscription";
import { card, field, words } from "./format";

const QUOTAS = [["maxStudents", "Max students"], ["maxStaff", "Max staff"], ["maxStorageGb", "Max storage (GB)"], ["maxMonthlySms", "Max monthly SMS"]] as const;

const OVERRIDES = [["maxMembers", "Max members"], ["maxBatches", "Max batches"], ["maxCourses", "Max connected courses"], ["maxCampuses", "Max campuses"]] as const;

const initial = (s: Subscription): SubscriptionInput => ({
  tier: s.tier, billingCycle: s.billingCycle, status: s.status === "PAST_DUE" ? "GRACE" : s.status, renewalDate: s.renewalDate,
  graceEndsOn: s.graceEndsOn, price: s.price,
  limits: { maxStudents: s.limits.maxStudents, maxStaff: s.limits.maxStaff, maxStorageGb: s.limits.maxStorageGb, maxMonthlySms: s.limits.maxMonthlySms,
    ...s.overrides },
});
const number = (value: string) => (value === "" ? null : Number(value));

export function PlanForm({ tenant, saving, onSave }: { tenant: Subscription; saving: boolean; onSave: (body: SubscriptionInput) => void }) {
  const [form, setForm] = React.useState<SubscriptionInput>(() => initial(tenant));
  const [asking, setAsking] = React.useState(false);
  const set = (patch: Partial<SubscriptionInput>) => setForm((f) => ({ ...f, ...patch }));
  const choose = (label: string, key: "tier" | "billingCycle" | "status", options: string[]) => (
    <label className="text-sm">{label}
      <select className={field} value={form[key]} onChange={(e) => set({ [key]: e.target.value })}>
        {options.map((o) => <option key={o} value={o}>{words(o)}</option>)}
      </select>
    </label>
  );
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (form.status === "SUSPENDED" && tenant.status !== "SUSPENDED") setAsking(true);
    else onSave(form);
  };
  return (
    <form className={card} onSubmit={submit} aria-label="Plan">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {choose("Plan tier", "tier", ["STARTER", "GROWTH", "ENTERPRISE"])}
        {choose("Billing cycle", "billingCycle", ["MONTHLY", "ANNUAL", "LIFETIME"])}
        {choose("Status", "status", ["ACTIVE", "TRIAL", "GRACE", "SUSPENDED"])}
        <label className="text-sm">Renewal date<input type="date" className={field} value={form.renewalDate ?? ""} onChange={(e) => set({ renewalDate: e.target.value || null })} /></label>
        <label className="text-sm">Grace period ends<input type="date" className={field} value={form.graceEndsOn ?? ""} onChange={(e) => set({ graceEndsOn: e.target.value || null })} /></label>
        <label className="text-sm">Recurring price (₹)<input type="number" min={0} className={field} value={form.price ?? ""} onChange={(e) => set({ price: number(e.target.value) })} /></label>
        {QUOTAS.map(([key, label]) => (
          <label key={key} className="text-sm">{label}
            <input type="number" min={0} className={field} value={form.limits[key] ?? ""} onChange={(e) => set({ limits: { ...form.limits, [key]: number(e.target.value) } })} />
          </label>
        ))}
        {OVERRIDES.map(([key, label]) => (
          <label key={key} className="text-sm">{label}
            <input type="number" min={1} placeholder="Plan default" className={field} value={form.limits[key] ?? ""}
              onChange={(e) => set({ limits: { ...form.limits, [key]: number(e.target.value) } })} />
          </label>
        ))}
      </div>
      <p className="mt-3 text-xs text-ink-500">Student and staff quotas block new people once reached. Storage and SMS are recorded but not metered. Suspension is manual: a passed grace date does not suspend on its own.</p>
      <button type="submit" disabled={saving} className="mt-3 rounded-lg bg-ink-900 px-4 py-2 text-sm font-medium text-white">{saving ? "Saving…" : "Save plan"}</button>
      <ConfirmModal open={asking} title={`Suspend ${tenant.name}?`} message="Everyone on this campus is locked out of Campus OS until you restore it."
        confirmLabel="Suspend campus" danger pending={saving} onConfirm={() => { setAsking(false); onSave(form); }} onCancel={() => setAsking(false)} />
    </form>
  );
}
