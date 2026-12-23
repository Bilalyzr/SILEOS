/** Current plan at a glance. */
import { Link } from "react-router-dom";
import { StatusBadge } from "@/components/shared/StatusBadge";
import type { SubscriptionPlan } from "@/types/governance";

export function PlanBanner({ plan }: { plan: SubscriptionPlan }) {
  const fact = (label: string, value: string) => (
    <div><p className="text-xs uppercase tracking-wider text-ink-500">{label}</p><p className="text-sm font-medium text-ink-900">{value}</p></div>
  );
  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-ink-900/10 bg-white p-4">
      <div className="flex items-center gap-3">
        <span className="rounded-full bg-orange-500 px-3 py-1 text-xs font-bold text-white">{plan.tier}</span>
        <span className="font-semibold text-ink-900">{plan.planName}</span>
        <StatusBadge status={plan.status === "ACTIVE" ? "active" : plan.status === "TRIAL" ? "pending" : "overdue"} label={plan.status.replace("_", " ").toLowerCase()} />
      </div>
      {fact("Billing cycle", plan.billingCycle === "ANNUAL" ? "Annual" : "Monthly")}
      {fact("Renewal date", plan.renewalDate ?? "Not set")}
      <Link to={`/institutions/${plan.institutionId}/plan`} className="rounded-lg bg-ink-900 px-4 py-2 text-sm font-medium text-white">Contact Sales / Upgrade Plan</Link>
    </section>
  );
}
