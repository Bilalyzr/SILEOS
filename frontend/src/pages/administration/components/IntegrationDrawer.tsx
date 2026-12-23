/** Configure one connector. The saved secret is never shown; typing a new one replaces it. */
import * as React from "react";
import { Button } from "@/components/ui/button";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import type { IntegrationConfig, IntegrationInput } from "@/types/governance";
import type { Connector } from "./connectors";
import { FIELD } from "./ui";

interface Props { connector: Connector | null; saved?: IntegrationConfig; onClose: () => void; onSave: (body: IntegrationInput) => Promise<boolean> }

export function IntegrationDrawer({ connector, saved, onClose, onSave }: Props) {
  const [name, setName] = React.useState("");
  const [config, setConfig] = React.useState<Record<string, string>>({});
  const [secret, setSecret] = React.useState("");
  const [pending, setPending] = React.useState(false);

  React.useEffect(() => {
    setName(saved?.providerName ?? connector?.providers[0] ?? "");
    setConfig(Object.fromEntries(Object.entries(saved?.publicConfigJson ?? {}).map(([k, v]) => [k, String(v)])));
    setSecret("");
  }, [connector, saved]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!connector) return;
    setPending(true);
    const ok = await onSave({ providerType: connector.type, providerName: name, isEnabled: saved?.isEnabled ?? false, publicConfigJson: config, ...(secret ? { secret } : {}) });
    setPending(false);
    if (ok) onClose();
  };

  return (
    <DetailDrawer open={!!connector} title={`Configure ${connector?.label ?? ""}`} onClose={onClose}>
      {connector ? (
        <form onSubmit={(e) => void submit(e)} className="space-y-3 text-sm">
          <label className="block">Provider
            <select className={FIELD} value={name} onChange={(e) => setName(e.target.value)}>
              {connector.providers.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
          {connector.fields.map(([key, label]) => (
            <label key={key} className="block">{label}
              <input className={FIELD} value={config[key] ?? ""} onChange={(e) => setConfig({ ...config, [key]: e.target.value })} />
            </label>
          ))}
          <label className="block">{saved?.maskedSecretPreview ? `New ${connector.secret} (saved: ${saved.maskedSecretPreview})` : connector.secret}
            <input type="password" autoComplete="new-password" minLength={8} className={FIELD} value={secret} onChange={(e) => setSecret(e.target.value)}
              placeholder={saved?.maskedSecretPreview ? "Empty keeps it, unless settings above change" : ""} />
          </label>
          <Button type="submit" disabled={pending}>Save</Button>
        </form>
      ) : null}
    </DetailDrawer>
  );
}
