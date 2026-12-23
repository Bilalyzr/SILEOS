/** Platform subscription invoices from the payment gateway (read only). */
import { useQuery } from "@tanstack/react-query";
import { governanceApi } from "@/api/governance";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import type { PlatformInvoice } from "@/types/governance";
import { errorText } from "../people-access/shared";

const COLUMNS: DataTableColumn<PlatformInvoice>[] = [
  { key: "invoiceNo", header: "Invoice No" },
  { key: "period", header: "Period", render: (i) => (i.periodStart ? `${i.periodStart} to ${i.periodEnd ?? "—"}` : "—") },
  { key: "amount", header: "Amount", render: (i) => <span className="tabular-nums">{i.currency} {i.amount.toLocaleString()}</span> },
  { key: "status", header: "Status" },
  { key: "url", header: "", render: (i) => (i.url ? <a href={i.url} target="_blank" rel="noreferrer" className="text-sm font-medium text-orange-700">View / download</a> : "—") },
];

export function BillingHistoryTab({ institutionId: id }: { institutionId: number }) {
  const bills = useQuery({ queryKey: ["gov", "billing", id], queryFn: () => governanceApi.billingHistory(id) });
  if (bills.isError) return <p role="alert" className="text-sm text-red-600">{errorText(bills.error, "Invoices could not be loaded.")}</p>;
  return (
    <div className="space-y-2">
      {bills.data && !bills.data.available ? <p role="alert" className="text-sm text-amber-700">The payment gateway could not be reached, so invoices are not shown.</p> : null}
      <DataTable<PlatformInvoice> rows={bills.data?.items ?? []} columns={COLUMNS} loading={bills.isLoading} rowKey={(i) => i.invoiceNo}
        searchKeys={["invoiceNo", "status"]} emptyTitle="No subscription invoices" emptyDescription="Invoices appear once a paid subscription has been billed." />
    </div>
  );
}
