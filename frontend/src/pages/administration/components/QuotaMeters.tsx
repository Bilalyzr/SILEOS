/** Quota cards: green below 75%, amber to 90%, red above. Unmetered resources say so instead of showing 0. */
import type { SubscriptionPlan, UsageSnapshot } from "@/types/governance";

export function quotaTone(percent: number): "emerald" | "amber" | "rose" {
  return percent > 90 ? "rose" : percent >= 75 ? "amber" : "emerald";
}
const BAR = { emerald: "bg-emerald-500", amber: "bg-amber-500", rose: "bg-rose-500" };

function Meter({ label, used, limit, unit = "" }: { label: string; used: number | null; limit: number; unit?: string }) {
  const percent = used !== null && limit > 0 ? (used / limit) * 100 : 0;
  return (
    <div className="rounded-xl border border-ink-900/10 bg-white p-4">
      <p className="text-xs uppercase tracking-wider text-ink-500">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-ink-900">
        {used === null ? "—" : used.toLocaleString()} / {limit.toLocaleString()}{unit}
      </p>
      {used === null ? <p className="mt-2 text-xs text-ink-500">Not metered yet</p> : (
        <div role="meter" aria-label={label} aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100} className="mt-2 h-2 rounded-full bg-ink-900/10">
          <div className={`h-2 rounded-full ${BAR[quotaTone(percent)]}`} style={{ width: `${Math.min(percent, 100)}%` }} />
        </div>
      )}
    </div>
  );
}

export function QuotaMeters({ plan, usage }: { plan: SubscriptionPlan; usage: UsageSnapshot }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Meter label="Student Seats" used={usage.activeStudents} limit={plan.limits.maxStudents} />
      <Meter label="Staff Accounts" used={usage.activeStaff} limit={plan.limits.maxStaff} />
      <Meter label="Storage Usage" used={null} limit={plan.limits.maxStorageGb} unit=" GB" />
      <Meter label="Monthly SMS / Notification Credits" used={null} limit={plan.limits.maxMonthlySms} />
    </div>
  );
}
