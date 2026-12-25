/** Step 3: plan preset, editable quotas, billing terms and module switches. */
import { words } from "@/pages/superadmin/subscription/format";
import { Check, Field, Heading } from "./Fields";
import { applyPreset, isCustomized, QUOTA_FIELDS, type StepProps, type WizardForm } from "./types";

export function StepPlanQuotasModules({ form, set, errors, config }: StepProps) {
  const toggle = (key: string, on: boolean) => set({
    modules: { ...form.modules, [key]: on, ...(key === "FINANCE" && !on ? { ONLINE_PAYMENTS: false } : {}) },
  });
  const input = (key: "startDate" | "renewalDate" | "priceAmount" | "notes", label: string, type: string) => (
    <Field label={label} error={errors[key]}>
      <input type={type} min={type === "number" ? 0 : undefined} value={form[key]} onChange={(e) => set({ [key]: e.target.value } as Partial<WizardForm>)} />
    </Field>
  );
  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label="Plan preset" className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {config.presets.map(({ preset, quotas }) => (
          <button key={preset} type="button" role="radio" aria-checked={form.planPreset === preset} onClick={() => set(applyPreset(config, preset))}
            className={`rounded-xl border p-3 text-left ${form.planPreset === preset ? "border-[#EA580C] bg-orange-50" : "border-slate-200"}`}>
            <span className="block text-sm font-semibold text-[#0F172A]">{words(preset)}</span>
            <span className="block text-xs text-slate-500">{preset === "CUSTOM" ? "Your own numbers" : `${quotas.maxMembers.toLocaleString("en-IN")} members`}</span>
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <Heading>Quotas</Heading>
        {isCustomized(form, config) ? <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-semibold text-[#EA580C]">Customized</span> : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        {QUOTA_FIELDS.map(([key, label]) => (
          <Field key={key} label={label} error={errors[key]}>
            <input type="number" min={1} value={form.quotas[key]} onChange={(e) => set({ quotas: { ...form.quotas, [key]: e.target.value } })} />
          </Field>
        ))}
      </div>
      <p className="text-xs text-slate-500">Members, students, staff, batches, courses and campuses are enforced. Storage and SMS are recorded but not metered yet.</p>
      <Heading>Billing</Heading>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Status">
          <select value={form.status} onChange={(e) => set({ status: e.target.value as WizardForm["status"] })}>
            <option value="ACTIVE">Active</option><option value="TRIAL">Trial</option>
          </select>
        </Field>
        <Field label="Billing cycle">
          <select value={form.billingCycle} onChange={(e) => set({ billingCycle: e.target.value as WizardForm["billingCycle"] })}>
            <option value="MONTHLY">Monthly</option><option value="ANNUAL">Annual</option><option value="LIFETIME">Lifetime</option>
          </select>
        </Field>
        {input("startDate", "Start date", "date")}
        {form.billingCycle !== "LIFETIME" ? input("renewalDate", form.status === "TRIAL" ? "Trial ends" : "Renewal date", "date") : null}
        {input("priceAmount", "Price (₹)", "number")}
        {input("notes", "Billing notes", "text")}
      </div>
      <p className="text-xs text-slate-500">A blank renewal date is filled from the cycle. A price above zero raises the first invoice.</p>
      <Heading>Modules</Heading>
      <div className="grid gap-2 sm:grid-cols-3">
        <Check label="Academics" checked disabled onChange={() => {}} hint="Part of every plan" />
        {config.modules.map((key) => (
          <Check key={key} label={words(key)} checked={!!form.modules[key]} onChange={(on) => toggle(key, on)}
            disabled={key === "ONLINE_PAYMENTS" && !form.modules.FINANCE} hint={key === "ONLINE_PAYMENTS" ? "Needs Finance" : undefined} />
        ))}
      </div>
      {errors.modules ? <p role="alert" className="text-xs text-red-600">{errors.modules}</p> : null}
    </div>
  );
}
