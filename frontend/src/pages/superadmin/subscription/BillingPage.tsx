/** /superadmin/billing: SaaS invoices and the record of every plan, module and suspension change. */
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { subscriptionApi } from "@/api/subscription";
import { saveBlob } from "@/pages/administration/components/ui";
import type { Subscription } from "@/types/subscription";
import { card, day, errorText, field, rupees, words } from "./format";
import { SubscriptionFrame } from "./SubscriptionFrame";

function Body({ tenant }: { tenant: Subscription }) {
  const id = tenant.institutionId;
  const cache = useQueryClient();
  const invoices = useQuery({ queryKey: ["sileos", "invoices", id], queryFn: () => subscriptionApi.invoices(id) });
  const events = useQuery({ queryKey: ["sileos", "events", id], queryFn: () => subscriptionApi.events(id) });
  const [form, setForm] = React.useState({ periodStart: "", periodEnd: "", amount: String(tenant.price ?? "") });
  const run = useMutation({
    mutationFn: async (job: () => Promise<unknown>) => job(),
    onSuccess: () => void cache.invalidateQueries({ queryKey: ["sileos"] }),
    onError: (e) => toast.error(errorText(e, "That did not work.")),
  });
  const download = async (invoiceId: number, number: string) => {
    try { saveBlob(await subscriptionApi.downloadInvoice(id, invoiceId), `${number}.html`); }
    catch (e) { toast.error(errorText(e, "The download failed.")); }
  };
  const input = (label: string, key: keyof typeof form, type: string) => (
    <label className="text-sm">{label}<input required type={type} min={type === "number" ? 1 : undefined} className={field} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></label>
  );
  return (
    <>
      <form className={card} aria-label="New invoice" onSubmit={(e) => { e.preventDefault(); run.mutate(() => subscriptionApi.createInvoice(id, { ...form, amount: Number(form.amount) })); }}>
        <div className="grid items-end gap-3 sm:grid-cols-4">
          {input("Period start", "periodStart", "date")}{input("Period end", "periodEnd", "date")}{input("Amount (₹)", "amount", "number")}
          <button type="submit" disabled={run.isPending} className="rounded-lg bg-ink-900 px-4 py-2 text-sm font-medium text-white">Generate invoice</button>
        </div>
      </form>
      <section className={`${card} overflow-x-auto`} aria-label="Invoices">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-ink-500"><th>Invoice</th><th>Period</th><th>Amount</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {(invoices.data ?? []).map((i) => (
              <tr key={i.id} className="border-t border-ink-900/10">
                <td className="py-2">{i.number}</td><td>{day(i.periodStart)} – {day(i.periodEnd)}</td><td className="tabular-nums">{rupees(i.amount)}</td><td>{words(i.status)}</td>
                <td className="space-x-3 text-right">
                  {i.status === "DUE" ? <button type="button" className="underline" onClick={() => run.mutate(() => subscriptionApi.markPaid(id, i.id))}>Mark paid</button> : null}
                  <button type="button" className="underline" onClick={() => void download(i.id, i.number)}>Download</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {invoices.data && !invoices.data.length ? <p className="text-sm text-ink-600">No invoices yet.</p> : null}
        <p className="mt-2 text-xs text-ink-500">“Mark paid” records a payment received elsewhere. These are not GST tax invoices.</p>
      </section>
      <section className={card} aria-label="Subscription log">
        <h2 className="mb-2 font-semibold">Subscription log</h2>
        <ul className="divide-y divide-ink-900/10 text-sm">
          {(events.data ?? []).map((e) => (
            <li key={e.id} className="py-2">
              <span className="font-medium">{words(e.action)}</span> · {e.targetLabel}
              <span className="block break-words text-xs text-ink-500">{e.actorName} · {day(e.createdAt)}{e.afterSummary ? ` · ${e.afterSummary}` : ""}</span>
            </li>
          ))}
        </ul>
        {events.data && !events.data.length ? <p className="text-sm text-ink-600">Nothing recorded yet.</p> : null}
      </section>
    </>
  );
}

export function BillingPage() {
  return <SubscriptionFrame title="Billing & Logs" subtitle="SaaS invoices and every subscription change">{(t) => <Body tenant={t} />}</SubscriptionFrame>;
}
