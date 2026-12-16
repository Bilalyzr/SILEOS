/** Expenses & Vendor Payouts (F4 /finance/expenses): 3-tab structure —
 * Expense Ledger & Approvals, Vendors Directory, Cross-Module Cost Feed & Petty Cash. */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import { financeService, type ExpenseRecord, type FinanceVendor, type PettyCashRow, type CrossModuleCostFeed } from "@/services/financeService";
import { ExpenseLedgerTab } from "./ExpenseLedgerTab";
import { VendorsTab } from "./VendorsTab";
import { CostFeedTab } from "./CostFeedTab";

const TABS = [
  { key: "ledger", label: "Expense Ledger & Approvals" },
  { key: "vendors", label: "Vendors Directory" },
  { key: "costfeed", label: "Cost Feed & Petty Cash" },
] as const;

export function ExpensesPage({ iid }: { iid: number }) {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("ledger");
  const [refreshKey, setRefreshKey] = useState(0);

  const expenses = useQuery({
    queryKey: ["finance-expenses", iid, refreshKey],
    queryFn: () => financeService.expenses(iid, { limit: 300 }),
  });
  const vendors = useQuery({
    queryKey: ["finance-vendors", iid, refreshKey],
    queryFn: () => financeService.vendors(iid),
  });
  const costFeed = useQuery({
    queryKey: ["finance-cost-feed", iid, refreshKey],
    queryFn: () => financeService.costFeed(iid),
  });
  const pettyCash = useQuery({
    queryKey: ["finance-petty-cash", iid, refreshKey],
    queryFn: () => financeService.pettyCashList(iid),
  });

  const refresh = () => setRefreshKey((k) => k + 1);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Expense tabs">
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

      {tab === "ledger" ? (
        <ExpenseLedgerTab
          iid={iid}
          expenses={expenses.data ?? []}
          loading={expenses.isLoading}
          vendors={vendors.data ?? []}
          onChanged={refresh}
        />
      ) : null}

      {tab === "vendors" ? (
        <VendorsTab
          iid={iid}
          vendors={vendors.data ?? []}
          loading={vendors.isLoading}
          onChanged={refresh}
        />
      ) : null}

      {tab === "costfeed" ? (
        <CostFeedTab
          iid={iid}
          costFeed={costFeed.data}
          loading={costFeed.isLoading}
          pettyCash={pettyCash.data ?? []}
          loadingPetty={pettyCash.isLoading}
          onChanged={refresh}
        />
      ) : null}
    </div>
  );
}