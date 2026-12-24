/** The SILEOS invoices for this campus, read only. */
import { useQuery } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { governanceApi } from "@/api/governance";
import { saveBlob } from "@/pages/administration/components/ui";
import { card, day, errorText, rupees, words } from "@/pages/superadmin/subscription/format";

export function SubscriptionInvoices() {
  const invoices = useQuery({ queryKey: ["gov", "subscription-invoices"], queryFn: () => governanceApi.subscriptionInvoices() });
  const download = async (id: number, number: string) => {
    try { saveBlob(await governanceApi.subscriptionInvoice(id), `${number}.html`); }
    catch (e) { toast.error(errorText(e, "The download failed.")); }
  };
  return (
    <section className={`${card} overflow-x-auto`} aria-label="Invoices">
      <h2 className="mb-2 font-semibold">Invoices</h2>
      {invoices.isError ? <p role="alert" className="text-sm text-red-600">Invoices could not be loaded.</p> : null}
      {invoices.data?.length === 0 ? <p className="text-sm text-ink-600">No invoices yet.</p> : null}
      <ul className="divide-y divide-ink-900/10 text-sm">
        {(invoices.data ?? []).map((i) => (
          <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>{i.number} · {day(i.periodStart)} – {day(i.periodEnd)} · <span className="tabular-nums">{rupees(i.amount)}</span> · {words(i.status)}</span>
            <button type="button" className="underline" onClick={() => void download(i.id, i.number)}>Download</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
