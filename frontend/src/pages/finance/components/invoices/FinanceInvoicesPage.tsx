/** Invoices & Billing (F3 /finance/invoices): 3-tab structure — All Invoices
 * (filterable table + DetailDrawer), Bulk Term Billing Wizard (preview +
 * generate), Ad-Hoc & Cross-Module Sync Queue. */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "react-hot-toast";
import { CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import { financeService, type StudentInvoice, type InvoiceDetail } from "@/services/financeService";
import { InvoicesTable } from "./InvoicesTable";
import { InvoiceDetailDrawer } from "./InvoiceDetailDrawer";
import { BulkBillingWizard } from "./BulkBillingWizard";
import { AdHocSyncTab } from "./AdHocSyncTab";

const TABS = [
  { key: "all", label: "All Invoices" },
  { key: "bulk", label: "Bulk Term Billing" },
  { key: "adhoc", label: "Ad-Hoc & Sync Queue" },
] as const;

export function FinanceInvoicesPage({ iid }: { iid: number }) {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("all");
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceDetail | null>(null);

  // Refresh triggers
  const [refreshKey, setRefreshKey] = useState(0);

  const invoices = useQuery({
    queryKey: ["finance-invoices-paginated", iid, refreshKey],
    queryFn: () => financeService.invoicesPaginated(iid, { limit: 300 }),
  });

  const structures = useQuery({
    queryKey: ["finance-structures", iid],
    queryFn: () => financeService.structures(iid),
  });

  // The list rows carry no line items/receipts/ledger, so load the full detail before opening the drawer.
  const openInvoice = async (row: StudentInvoice) => {
    try {
      setSelectedInvoice(await financeService.invoiceDetail(iid, row.id));
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Could not load invoice");
    }
  };

  const refresh = () => setRefreshKey((k) => k + 1);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Invoice tabs">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            className={`rounded-pill px-4 py-1.5 text-sm font-medium transition ${
              tab === t.key ? "bg-ink-900 text-white" : "border border-ink-900/15 bg-limestone-50 text-ink-800 hover:bg-limestone-100"
            }`}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "all" ? (
        <>
          {invoices.isLoading ? (
            <CampusOsLoading label="Loading invoices…" />
          ) : (
            <InvoicesTable
              iid={iid}
              rows={invoices.data ?? []}
              onSelect={(row) => void openInvoice(row)}
            />
          )}
        </>
      ) : null}

      {tab === "bulk" ? (
        <BulkBillingWizard
          iid={iid}
          structures={structures.data ?? []}
          onGenerated={refresh}
        />
      ) : null}

      {tab === "adhoc" ? (
        <AdHocSyncTab iid={iid} onCreated={refresh} />
      ) : null}

      {selectedInvoice ? (
        <InvoiceDetailDrawer
          iid={iid}
          invoice={selectedInvoice}
          onClose={() => setSelectedInvoice(null)}
        />
      ) : null}
    </div>
  );
}