/** External connectors for one campus. */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { governanceApi } from "@/api/governance";
import type { IntegrationConfig, IntegrationInput } from "@/types/governance";
import { errorText } from "../people-access/shared";
import { CONNECTORS, type Connector } from "./connectors";
import { IntegrationCard } from "./IntegrationCard";
import { IntegrationDrawer } from "./IntegrationDrawer";

export function IntegrationsTab({ institutionId: id }: { institutionId: number }) {
  const client = useQueryClient();
  const list = useQuery({ queryKey: ["gov", "integrations", id], queryFn: () => governanceApi.integrations(id) });
  const [editing, setEditing] = React.useState<Connector | null>(null);
  const [busy, setBusy] = React.useState<number | null>(null);
  const savedFor = (c: Connector) => list.data?.find((i) => i.providerType === c.type);
  const refresh = () => client.invalidateQueries({ queryKey: ["gov", "integrations", id] });

  const save = async (body: IntegrationInput, existing?: IntegrationConfig): Promise<boolean> => {
    try {
      await governanceApi.saveIntegration(body, existing?.id, id);
      await refresh();
      toast.success("Saved");
      return true;
    } catch (error) {
      toast.error(errorText(error, "The connector could not be saved."));
      return false;
    }
  };
  const test = async (item: IntegrationConfig) => {
    setBusy(item.id);
    try {
      const result = await governanceApi.testIntegration(item.id, id);
      await refresh();
      if (result.lastTestStatus === "HEALTHY") toast.success(`${item.providerName} accepted the saved credentials`);
      else toast.error(result.lastTestError ?? "Not verified");
    } catch (error) {
      toast.error(errorText(error, "The test could not be run."));
    } finally {
      setBusy(null);
    }
  };

  if (list.isError) return <p role="alert" className="text-sm text-red-600">{errorText(list.error, "Connectors could not be loaded.")}</p>;
  return (
    <div className="space-y-3">
      <p className="text-xs text-ink-600">These settings are stored for Campus OS. Mail and payments still use the server's own settings, so switching a connector on does not yet change how they are sent.</p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {CONNECTORS.map((connector) => {
          const saved = savedFor(connector);
          return (
            <IntegrationCard key={connector.type} connector={connector} saved={saved} busy={!!saved && busy === saved.id}
              onConfigure={() => setEditing(connector)} onTest={() => saved && void test(saved)}
              onToggle={() => saved && void save({ providerType: saved.providerType, providerName: saved.providerName, isEnabled: !saved.isEnabled, publicConfigJson: saved.publicConfigJson }, saved)} />
          );
        })}
      </div>
      <IntegrationDrawer connector={editing} saved={editing ? savedFor(editing) : undefined} onClose={() => setEditing(null)}
        onSave={(body) => save(body, editing ? savedFor(editing) : undefined)} />
    </div>
  );
}
