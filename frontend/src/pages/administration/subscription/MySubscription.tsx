/** /administration/plan-usage for the campus admin: the plan SILEOS set, live usage, and a way to ask for more. */
import * as React from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { governanceApi } from "@/api/governance";
import { institutionApi } from "@/api/institutions";
import { usePermission } from "@/auth/rbac/usePermission";
import { useWorkspace, WorkspaceFrame } from "@/pages/campus/workspace-helpers";
import { card, day, errorText, field, words } from "@/pages/superadmin/subscription/format";
import { CampusProfileCard } from "./CampusProfileCard";
import { SubscriptionInvoices } from "./SubscriptionInvoices";

function UpgradeRequest({ institutionId }: { institutionId: number }) {
  const [plan, setPlan] = React.useState("campus");
  const [note, setNote] = React.useState("");
  const send = useMutation({
    mutationFn: () => institutionApi.requestPlan(institutionId, plan, note),
    onSuccess: () => { toast.success("Request sent to SILEOS"); setNote(""); },
    onError: (e) => toast.error(errorText(e, "The request could not be sent.")),
  });
  return (
    <form className={card} aria-label="Upgrade or contact SILEOS" onSubmit={(e) => { e.preventDefault(); send.mutate(); }}>
      <h2 className="mb-2 font-semibold">Upgrade / Contact SILEOS</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-sm">Plan wanted
          <select className={field} value={plan} onChange={(e) => setPlan(e.target.value)}><option value="campus">Growth</option><option value="enterprise">Enterprise</option></select>
        </label>
        <label className="text-sm sm:col-span-2">Message<input className={field} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      </div>
      <button type="submit" disabled={send.isPending} className="mt-3 rounded-lg bg-ink-900 px-4 py-2 text-sm font-medium text-white">Send request</button>
    </form>
  );
}

function Details({ institutionId }: { institutionId: number }) {
  const plan = useQuery({ queryKey: ["gov", "plan", institutionId], queryFn: () => governanceApi.plan(institutionId) });
  const seats = useQuery({ queryKey: ["gov", "seats"], queryFn: () => governanceApi.seats() });
  const modules = useQuery({ queryKey: ["gov", "flags", institutionId], queryFn: () => governanceApi.featureFlags(institutionId) });
  if (plan.isError) return <p role="alert" className="text-sm text-red-600">The plan could not be loaded.</p>;
  const p = plan.data;
  if (!p) return <p className="text-sm text-ink-500">Loading…</p>;
  return (
    <>
      <section className={card} aria-label="Plan">
        <h2 className="mb-2 font-semibold">{words(p.tier)} plan</h2>
        <p className="text-sm text-ink-600">Billed {words(p.billingCycle).toLowerCase()} · renews {day(p.renewalDate)}. Only SILEOS can change this.</p>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2">
          {Object.entries(seats.data ?? {}).map(([kind, s]) => (
            <div key={kind}><dt className="text-xs text-ink-500">{words(kind)} seats</dt><dd className="text-lg font-semibold tabular-nums">{s.used} / {s.limit ?? "no limit"}</dd></div>
          ))}
          {([["Members", p.limits.maxMembers], ["Batches", p.limits.maxBatches], ["Connected courses", p.limits.maxCourses], ["Campuses", p.limits.maxCampuses]] as const).map(([label, limit]) => (
            <div key={label}><dt className="text-xs text-ink-500">{label} limit</dt><dd className="text-lg font-semibold tabular-nums">{limit?.toLocaleString("en-IN") ?? "no limit"}</dd></div>
          ))}
          <div><dt className="text-xs text-ink-500">Storage quota</dt><dd className="text-lg font-semibold tabular-nums">{p.limits.maxStorageGb == null ? "no limit" : `${p.limits.maxStorageGb} GB`}</dd><dd className="text-xs text-ink-500">Usage not measured yet</dd></div>
          <div><dt className="text-xs text-ink-500">Monthly SMS quota</dt><dd className="text-lg font-semibold tabular-nums">{p.limits.maxMonthlySms?.toLocaleString("en-IN") ?? "no limit"}</dd><dd className="text-xs text-ink-500">Usage not measured yet</dd></div>
        </dl>
      </section>
      <section className={card} aria-label="Modules">
        <h2 className="mb-2 font-semibold">Modules</h2>
        <ul className="grid gap-2 text-sm sm:grid-cols-2 xl:grid-cols-4">
          {(modules.data ?? []).map((m) => <li key={m.moduleKey}>{words(m.moduleKey)}: <strong>{m.enabled ? "Included" : "Not included"}</strong></li>)}
        </ul>
      </section>
    </>
  );
}

export function MySubscription() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission="administration.plan.view" title="Plan & Usage" subtitle="Your SILEOS subscription (read only)">
      {ws ? <div className="min-w-0 space-y-4"><CampusProfileCard /><Details institutionId={ws.institutionId} /><SubscriptionInvoices /><UpgradeRequest institutionId={ws.institutionId} /></div> : null}
    </WorkspaceFrame>
  );
}
