/** Webhook endpoints: add, enable or disable, and send a test event. */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { governanceApi } from "@/api/governance";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { Button } from "@/components/ui/button";
import type { WebhookSubscription } from "@/types/governance";
import { errorText } from "../people-access/shared";
import { FIELD, Pill, Switch } from "./ui";

export function WebhooksSection({ institutionId: id }: { institutionId: number }) {
  const client = useQueryClient();
  const hooks = useQuery({ queryKey: ["gov", "hooks", id], queryFn: () => governanceApi.webhooks(id) });
  const [url, setUrl] = React.useState("");
  const [events, setEvents] = React.useState("");

  const run = async (call: () => Promise<unknown>, done?: string) => {
    try { await call(); if (done) toast.success(done); await client.invalidateQueries({ queryKey: ["gov", "hooks", id] }); return true; }
    catch (error) { toast.error(errorText(error, "The webhook could not be changed.")); return false; }
  };
  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    const list = events.split(",").map((e) => e.trim()).filter(Boolean);
    if (await run(() => governanceApi.saveWebhook({ url, events: list, isActive: true }, undefined, id), "Webhook added")) { setUrl(""); setEvents(""); }
  };
  const test = (hook: WebhookSubscription) => run(async () => {
    const result = await governanceApi.testWebhook(hook.id, id);
    if (result.error) toast.error(result.error); else toast.success("Test event delivered");
  });

  const columns: DataTableColumn<WebhookSubscription>[] = [
    { key: "url", header: "Endpoint URL", render: (h) => <span className="break-all text-xs">{h.url}</span> },
    { key: "events", header: "Events", render: (h) => h.events.join(", ") },
    { key: "lastDeliveryStatus", header: "Delivery", render: (h) => <Pill tone={h.lastDeliveryStatus === "DELIVERED" ? "good" : h.lastDeliveryStatus === "FAILED" ? "bad" : "plain"}>{h.lastDeliveryStatus.toLowerCase()}</Pill> },
    { key: "isActive", header: "Enabled", render: (h) => <Switch on={h.isActive} label={`${h.url} enabled`} onClick={() => void run(() => governanceApi.saveWebhook({ url: h.url, events: h.events, isActive: !h.isActive }, h.id, id))} /> },
    { key: "actions", header: "", render: (h) => <Button type="button" variant="outline" onClick={() => void test(h)}>Send Test Event</Button> },
  ];

  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold text-ink-900">Webhooks</h3>
      <p className="text-xs text-ink-600">Only test events are sent for now; Campus OS does not yet deliver its own events.</p>
      <form onSubmit={(e) => void add(e)} className="flex flex-wrap gap-2">
        <input aria-label="Endpoint URL" type="url" required placeholder="https://…" className={`${FIELD} max-w-sm`} value={url} onChange={(e) => setUrl(e.target.value)} />
        <input aria-label="Events" required placeholder="Events, comma separated" className={`${FIELD} max-w-xs`} value={events} onChange={(e) => setEvents(e.target.value)} />
        <Button type="submit">Add webhook</Button>
      </form>
      <DataTable<WebhookSubscription> rows={hooks.data ?? []} columns={columns} loading={hooks.isLoading} rowKey={(h) => h.id} searchKeys={[]} emptyTitle="No webhooks" />
    </section>
  );
}
