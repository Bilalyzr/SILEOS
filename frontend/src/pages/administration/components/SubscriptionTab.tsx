/** Plan summary, live quotas and traffic. */
import { useQuery } from "@tanstack/react-query";
import { governanceApi } from "@/api/governance";
import { errorText } from "../people-access/shared";
import { ActivityChart } from "./ActivityChart";
import { PlanBanner } from "./PlanBanner";
import { QuotaMeters } from "./QuotaMeters";

export function SubscriptionTab({ institutionId: id }: { institutionId: number }) {
  const plan = useQuery({ queryKey: ["gov", "plan", id], queryFn: () => governanceApi.plan(id) });
  const usage = useQuery({ queryKey: ["gov", "usage", id], queryFn: () => governanceApi.usage(id), refetchInterval: 60_000 });
  const history = useQuery({ queryKey: ["gov", "activity", id], queryFn: () => governanceApi.activity(id) });
  const error = plan.error ?? usage.error;

  if (error) return <p role="alert" className="text-sm text-red-600">{errorText(error, "The plan could not be loaded.")}</p>;
  if (!plan.data || !usage.data) return <p className="text-sm text-ink-500">Loading plan…</p>;
  return (
    <div className="space-y-4">
      <PlanBanner plan={plan.data} />
      <QuotaMeters plan={plan.data} usage={usage.data} />
      {history.data ? <ActivityChart history={history.data} /> : null}
      {history.isError ? <p role="alert" className="text-sm text-red-600">Activity history could not be loaded.</p> : null}
    </div>
  );
}
