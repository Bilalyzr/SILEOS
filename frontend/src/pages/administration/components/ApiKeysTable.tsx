/** Issued keys with revoke. */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { governanceApi } from "@/api/governance";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { Button } from "@/components/ui/button";
import type { ApiKeyRecord } from "@/types/governance";
import { errorText, when } from "../people-access/shared";
import { ApiKeyDialog } from "./ApiKeyDialog";
import { Pill } from "./ui";

export function ApiKeysTable({ institutionId: id }: { institutionId: number }) {
  const client = useQueryClient();
  const keys = useQuery({ queryKey: ["gov", "keys", id], queryFn: () => governanceApi.apiKeys(id) });
  const [adding, setAdding] = React.useState(false);
  const [revoking, setRevoking] = React.useState<ApiKeyRecord | null>(null);
  const refresh = () => void client.invalidateQueries({ queryKey: ["gov", "keys", id] });

  const revoke = async () => {
    if (!revoking) return;
    try { await governanceApi.revokeApiKey(revoking.id, id); refresh(); toast.success("Key revoked"); }
    catch (error) { toast.error(errorText(error, "The key could not be revoked.")); }
    finally { setRevoking(null); }
  };

  const columns: DataTableColumn<ApiKeyRecord>[] = [
    { key: "name", header: "Name" },
    { key: "prefix", header: "Key", render: (k) => <span className="font-mono text-xs">{k.prefix}…</span> },
    { key: "scopes", header: "Scopes", render: (k) => k.scopes.join(", ") || "—" },
    { key: "expiresAt", header: "Expires", render: (k) => when(k.expiresAt, "Never") },
    { key: "status", header: "Status", render: (k) => <Pill tone={k.status === "ACTIVE" ? "good" : "bad"}>{k.status.toLowerCase()}</Pill> },
    { key: "actions", header: "", render: (k) => (k.status === "ACTIVE" ? <Button type="button" variant="outline" onClick={() => setRevoking(k)}>Revoke</Button> : null) },
  ];

  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink-900">API keys</h3>
        <Button type="button" onClick={() => setAdding(true)}>Generate API Key</Button>
      </div>
      <p className="text-xs text-ink-600">Keys are issued and recorded here, but no API accepts them yet.</p>
      <DataTable<ApiKeyRecord> rows={keys.data ?? []} columns={columns} loading={keys.isLoading} rowKey={(k) => k.id} searchKeys={[]} emptyTitle="No keys" />
      <ApiKeyDialog open={adding} institutionId={id} onClose={() => setAdding(false)} onCreated={refresh} />
      <ConfirmModal open={!!revoking} title="Revoke key" message={`${revoking?.name ?? ""} stops being valid for good.`} confirmLabel="Revoke" danger
        onConfirm={() => void revoke()} onCancel={() => setRevoking(null)} />
    </section>
  );
}
