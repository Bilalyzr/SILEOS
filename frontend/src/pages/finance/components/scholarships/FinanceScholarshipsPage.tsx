/** Scholarships, Concessions & Refunds (F3 /finance/scholarships): 3-tab
 * structure — Scholarship & Concession Schemes, Maker-Checker Concessions,
 * Refunds & Security Deposit Settlements. */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import { financeService, type ScholarshipScheme, type ConcessionRequestRow, type RefundRequestRow } from "@/services/financeService";
import { SchemesTab } from "./SchemesTab";
import { ConcessionsTab } from "./ConcessionsTab";
import { RefundsTab } from "./RefundsTab";

const TABS = [
  { key: "schemes", label: "Schemes" },
  { key: "concessions", label: "Concessions" },
  { key: "refunds", label: "Refunds" },
] as const;

export function FinanceScholarshipsPage({ iid }: { iid: number }) {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("schemes");
  const [refreshKey, setRefreshKey] = useState(0);

  const schemes = useQuery({
    queryKey: ["finance-schemes", iid, refreshKey],
    queryFn: () => financeService.scholarshipSchemeList(iid),
  });

  const concessions = useQuery({
    queryKey: ["finance-concessions", iid, refreshKey],
    queryFn: () => financeService.concessionsList(iid),
  });

  const refunds = useQuery({
    queryKey: ["finance-refunds", iid, refreshKey],
    queryFn: () => financeService.refundsList(iid),
  });

  const refresh = () => setRefreshKey((k) => k + 1);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Scholarship tabs">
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

      {tab === "schemes" ? (
        <SchemesTab iid={iid} schemes={schemes.data ?? []} onChanged={refresh} />
      ) : null}

      {tab === "concessions" ? (
        <ConcessionsTab
          iid={iid}
          concessions={concessions.data ?? []}
          onChanged={refresh}
        />
      ) : null}

      {tab === "refunds" ? (
        <RefundsTab iid={iid} refunds={refunds.data ?? []} onChanged={refresh} />
      ) : null}
    </div>
  );
}