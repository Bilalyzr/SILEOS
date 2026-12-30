/** /superadmin/dashboard: the subscription at a glance. */
import * as React from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { subscriptionApi } from "@/api/subscription";
import { BandSkeleton, DashboardError, KpiStrip } from "@/components/analytics/DashboardCanvas";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import type { OneTimePassword, Subscription, SubscriptionDashboardData } from "@/types/subscription";
import { DashboardCharts } from "./DashboardCharts";
import { card, day, errorText, rupees, words } from "./format";
import { OneTimePasswordNote } from "./OneTimePasswordNote";
import { SubscriptionFrame } from "./SubscriptionFrame";
import { UpgradeRequests } from "./UpgradeRequests";

export const kpis = (s: Subscription) => {
  const { students, staff } = s.seats;
  const limit = students.limit == null || staff.limit == null ? "no limit" : (students.limit + staff.limit).toLocaleString("en-IN");
  return [
    { label: "Subscription", value: `${words(s.status)} · ${words(s.tier)}` },
    { label: "Seats used", value: `${students.used + staff.used} / ${limit}`, detail: students.warning || staff.warning ? "Close to the limit" : undefined },
    { label: s.billingCycle === "MONTHLY" ? "Monthly value" : s.billingCycle === "LIFETIME" ? "One-time value" : "Annual value", value: rupees(s.price) },
    { label: "Days to renewal", value: s.daysToRenewal ?? "Not set", detail: s.renewalDate ? day(s.renewalDate) : undefined },
  ];
};

function AdminCard({ data }: { data: SubscriptionDashboardData }) {
  const [asking, setAsking] = React.useState(false);
  const [password, setPassword] = React.useState<OneTimePassword | null>(null);
  const { admin, subscription } = data;
  const reset = useMutation({
    mutationFn: () => subscriptionApi.resetAccess(subscription.institutionId, admin!.userId),
    onSuccess: (made) => { setPassword(made); setAsking(false); },
    onError: (e) => { setAsking(false); toast.error(errorText(e, "Access could not be reset.")); },
  });
  return (
    <section className={card} aria-label="Connected campus admin">
      <h2 className="mb-2 text-[15px] font-semibold text-slate-900">Connected campus admin</h2>
      {admin ? (
        <div className="space-y-1 text-sm">
          <p className="font-medium">{admin.name}</p>
          <p className="break-words text-slate-600">{admin.email}</p>
          <p className="text-slate-600">{words(admin.status)} · last signed in {day(admin.lastActiveAt)}</p>
          <div className="flex flex-wrap gap-3 pt-2">
            <button type="button" className="rounded-xl border border-slate-200 px-3 py-1.5" onClick={() => setAsking(true)}>Reset access</button>
            <Link className="rounded-xl border border-slate-200 px-3 py-1.5" to={`/superadmin/campus-admins?campus=${subscription.institutionId}`}>Open linked admin status</Link>
          </div>
        </div>
      ) : <p className="text-sm">No admin linked. <Link className="underline" to={`/superadmin/campus-admins?campus=${subscription.institutionId}`}>Provision one</Link></p>}
      <OneTimePasswordNote value={password} onClose={() => setPassword(null)} />
      <ConfirmModal open={asking} title="Reset this admin's access?" message="Their current password stops working and they are signed out everywhere."
        confirmLabel="Reset access" danger pending={reset.isPending} onConfirm={() => reset.mutate()} onCancel={() => setAsking(false)} />
    </section>
  );
}

function Body({ tenant }: { tenant: Subscription }) {
  const query = useQuery({ queryKey: ["sileos", "dashboard", tenant.institutionId], queryFn: () => subscriptionApi.dashboard(tenant.institutionId) });
  if (query.isError) return <DashboardError what="the subscription dashboard" error={query.error} onRetry={() => void query.refetch()} />;
  const data = query.data;
  return (
    <>
      <KpiStrip items={kpis(data?.subscription ?? tenant)} loading={query.isLoading} />
      <UpgradeRequests institutionId={tenant.institutionId} />
      {data ? (
        <>
          <DashboardCharts data={data} />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <AdminCard data={data} />
            <section className={card} aria-label="Recent subscription events">
              <h2 className="mb-2 text-[15px] font-semibold text-slate-900">Recent plan changes</h2>
              {data.events.length ? (
                <ul className="divide-y divide-slate-100 text-sm">
                  {data.events.slice(0, 5).map((e) => <li key={e.id} className="py-2"><span className="font-medium">{words(e.action)}</span><span className="block text-xs text-slate-500">{e.targetLabel} · {e.actorName} · {day(e.createdAt)}</span></li>)}
                </ul>
              ) : <p className="text-sm text-slate-600">No changes recorded yet.</p>}
            </section>
          </div>
        </>
      ) : <BandSkeleton />}
    </>
  );
}

export function SubscriptionDashboard() {
  return <SubscriptionFrame title="Subscription Dashboard" subtitle="SILEOS platform owner: plans, seats and renewals">{(t) => <Body tenant={t} />}</SubscriptionFrame>;
}
