/** /administration/plan-usage */
import { BillingHistoryTab } from "./components/BillingHistoryTab";
import { FeatureFlagsTab } from "./components/FeatureFlagsTab";
import { SubscriptionTab } from "./components/SubscriptionTab";
import { TabbedFrame } from "./components/TabbedFrame";

export function PlanUsageWorkspace() {
  return (
    <TabbedFrame title="Plan & Usage" subtitle="Subscription, quotas, campus modules and billing history." permission="administration.plan.manage"
      tabs={[
        { key: "subscription", label: "Subscription & Quotas", render: (id) => <SubscriptionTab institutionId={id} /> },
        { key: "modules", label: "Module Feature Flags", render: (id) => <FeatureFlagsTab institutionId={id} /> },
        { key: "billing", label: "License & Billing History", render: (id) => <BillingHistoryTab institutionId={id} /> },
      ]} />
  );
}
