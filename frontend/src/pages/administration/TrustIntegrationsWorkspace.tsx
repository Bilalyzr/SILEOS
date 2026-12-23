/** /administration/trust-integrations */
import { ApiKeysTable } from "./components/ApiKeysTable";
import { IntegrationsTab } from "./components/IntegrationsTab";
import { MaintenanceTab } from "./components/MaintenanceTab";
import { SecurityTab } from "./components/SecurityTab";
import { TabbedFrame } from "./components/TabbedFrame";
import { WebhooksSection } from "./components/WebhooksSection";

export function TrustIntegrationsWorkspace() {
  return (
    <TabbedFrame title="Trust, Security & Integrations" subtitle="Connectors, keys, security rules and platform availability." permission="administration.trust.manage"
      tabs={[
        { key: "integrations", label: "External Integrations", render: (id) => <IntegrationsTab institutionId={id} /> },
        { key: "keys", label: "API Keys & Webhooks", render: (id) => <div className="space-y-6"><ApiKeysTable institutionId={id} /><WebhooksSection institutionId={id} /></div> },
        { key: "security", label: "Security & Sessions", render: () => <SecurityTab /> },
        { key: "maintenance", label: "Maintenance Mode", render: () => <MaintenanceTab /> },
      ]} />
  );
}
