/** One connector: state, masked key and actions. */
import { Button } from "@/components/ui/button";
import type { IntegrationConfig } from "@/types/governance";
import type { Connector } from "./connectors";
import { CARD, Pill, Switch } from "./ui";

const HEALTH = { HEALTHY: ["good", "Healthy"], FAILED: ["bad", "Failed"], UNTESTED: ["plain", "Untested"] } as const;

interface Props { connector: Connector; saved?: IntegrationConfig; busy: boolean; onConfigure: () => void; onTest: () => void; onToggle: () => void }

export function IntegrationCard({ connector, saved, busy, onConfigure, onTest, onToggle }: Props) {
  const [tone, label] = HEALTH[saved?.lastTestStatus ?? "UNTESTED"];
  return (
    <div className={`${CARD} space-y-2`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-ink-900">{connector.label}</p>
          <p className="text-xs text-ink-500">{saved ? saved.providerName : "Not configured"}</p>
        </div>
        <Switch on={saved?.isEnabled ?? false} label={`${connector.label} enabled`} disabled={!saved || busy} onClick={onToggle} />
      </div>
      <div className="flex items-center gap-2"><Pill tone={tone}>{label}</Pill><span className="font-mono text-xs text-ink-600">{saved?.maskedSecretPreview || "no key saved"}</span></div>
      {saved?.lastTestError ? <p className="text-xs text-ink-600">{saved.lastTestError}</p> : null}
      <div className="flex gap-2">
        <Button type="button" variant="outline" onClick={onConfigure}>Configure</Button>
        <Button type="button" variant="outline" disabled={!saved || busy} onClick={onTest}>Test Connection</Button>
      </div>
    </div>
  );
}
