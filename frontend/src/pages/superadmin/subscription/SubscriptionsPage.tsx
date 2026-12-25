/** /superadmin/subscriptions: plan, quotas and paid modules of one campus. */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { subscriptionApi } from "@/api/subscription";
import type { Subscription, SubscriptionInput } from "@/types/subscription";
import { AttributesCard } from "./AttributesCard";
import { card, errorText, words } from "./format";
import { PlanForm } from "./PlanForm";
import { SubscriptionFrame } from "./SubscriptionFrame";

function Body({ tenant }: { tenant: Subscription }) {
  const cache = useQueryClient();
  const done = (message: string) => { toast.success(message); void cache.invalidateQueries({ queryKey: ["sileos"] }); };
  const failed = (e: unknown) => toast.error(errorText(e, "The change was not saved."));
  const save = useMutation({ mutationFn: (body: SubscriptionInput) => subscriptionApi.save(tenant.institutionId, body), onSuccess: () => done("Plan saved"), onError: failed });
  const toggle = useMutation({
    mutationFn: (m: { key: string; enabled: boolean }) => subscriptionApi.setModule(tenant.institutionId, m.key, m.enabled),
    onSuccess: () => done("Module updated"), onError: failed,
  });
  return (
    <>
      <PlanForm tenant={tenant} saving={save.isPending} onSave={(body) => save.mutate(body)} />
      <section className={card} aria-label="Module entitlements">
        <h2 className="mb-2 font-semibold">Module entitlements</h2>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {tenant.modules.map((m) => (
            <label key={m.key} className="flex items-center justify-between gap-3 rounded-lg border border-ink-900/10 px-3 py-2 text-sm">
              {words(m.key)}
              <input type="checkbox" role="switch" checked={m.enabled} disabled={toggle.isPending} onChange={(e) => toggle.mutate({ key: m.key, enabled: e.target.checked })} />
            </label>
          ))}
        </div>
      </section>
      <AttributesCard institutionId={tenant.institutionId} />
    </>
  );
}

export function SubscriptionsPage() {
  return <SubscriptionFrame title="Plans & Entitlements" subtitle="Changes apply to the campus on its next request">{(t) => <Body tenant={t} />}</SubscriptionFrame>;
}
