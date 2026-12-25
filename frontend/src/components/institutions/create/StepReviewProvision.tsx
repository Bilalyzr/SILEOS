/** Step 5: review cards and a summary written from what was actually chosen. */
import { words } from "@/pages/superadmin/subscription/format";
import { isCustomized, type ProvisioningConfig, type WizardForm } from "./types";

export function summary(form: WizardForm, config: ProvisioningConfig): string {
  const q = form.quotas;
  const count = (value: string) => Number(value).toLocaleString("en-IN");
  const on = config.modules.filter((m) => form.modules[m]).map(words);
  const owner = form.ownerMode === "INVITE_NEW" ? `${form.owner.name.trim() || "A new campus admin"} will own it`
    : form.ownerMode === "LINK_EXISTING" ? `${form.owner.existing?.name || "The chosen admin"} will own it` : "You will own it";
  return `${words(form.planPreset)} plan${isCustomized(form, config) ? " (customized)" : ""} with space for ${count(q.maxMembers)} members, `
    + `${count(q.maxBatches)} batches and ${count(q.maxCourses)} connected courses. Modules: ${["Academics", ...on].join(", ")}. ${owner}.`;
}

export const Banner = ({ text }: { text: string }) => (
  <p data-testid="summary-banner" className="rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-sm text-[#9A3412]">{text}</p>
);

function Card({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <section className="rounded-xl border border-slate-200 p-3" aria-label={title}>
      <h3 className="mb-1 text-sm font-semibold text-[#0F172A]">{title}</h3>
      <dl className="space-y-1 text-sm">
        {rows.filter(([, value]) => value).map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3"><dt className="text-slate-500">{label}</dt><dd className="min-w-0 break-words text-right">{value}</dd></div>
        ))}
      </dl>
    </section>
  );
}

export function StepReviewProvision({ form, config }: { form: WizardForm; config: ProvisioningConfig }) {
  const q = form.quotas;
  return (
    <div className="space-y-3">
      <Banner text={summary(form, config)} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Card title="Institution" rows={[["Name", form.name], ["Type", words(form.type)], ["Web address name", form.slug], ["Code", form.code],
          ["Contact", [form.contactEmail, form.contactPhone].filter(Boolean).join(" · ")], ["City", form.address.city]]} />
        <Card title="Academics" rows={[["Year", form.academicYear], ["Timezone", form.timezone], ["Terms", words(form.termStructure)],
          ["Attendance", `${form.minAttendancePct}%`], ["Grading", words(form.gradingScalePreset)], ["Working days", form.workingDays.map(words).join(", ")]]} />
        <Card title="Subscription" rows={[["Status", words(form.status)], ["Billing", words(form.billingCycle)],
          ["Price", form.priceAmount ? `₹${Number(form.priceAmount).toLocaleString("en-IN")}` : "No invoice"], ["Students / staff", `${q.maxStudents} / ${q.maxStaff}`],
          ["Storage / SMS", `${q.maxStorageGb} GB / ${q.maxMonthlySms}`], ["Campuses", q.maxCampuses]]} />
        <Card title="Owner" rows={[["Mode", words(form.ownerMode)],
          ["Name", form.ownerMode === "INVITE_NEW" ? form.owner.name : form.owner.existing?.name ?? ""],
          ["Email", form.ownerMode === "INVITE_NEW" ? form.owner.email : form.owner.existing?.email ?? ""]]} />
      </div>
    </div>
  );
}
