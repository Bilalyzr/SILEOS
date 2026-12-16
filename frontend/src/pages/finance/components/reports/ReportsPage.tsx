/** Fee Structures & Financial Reports (F4 /finance/reports): 3-tab structure —
 * Fee Heads & Structures Config, Accounting & Collection Registers,
 * Compliance & Audit Trail. */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import { financeService, type FeeHead, type FeeStructure } from "@/services/financeService";
import { FeeHeadsTab } from "./FeeHeadsTab";
import { StructuresTab } from "./StructuresTab";
import { AccountingRegistersTab } from "./AccountingRegistersTab";
import { AuditTrailTab } from "./AuditTrailTab";

const TABS = [
  { key: "config", label: "Fee Heads & Structures" },
  { key: "registers", label: "Accounting Registers" },
  { key: "audit", label: "Compliance & Audit Trail" },
] as const;

export function ReportsPage({ iid }: { iid: number }) {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("config");
  const [refreshKey, setRefreshKey] = useState(0);

  const feeHeads = useQuery({
    queryKey: ["finance-fee-heads", iid, refreshKey],
    queryFn: () => financeService.heads(iid),
  });
  const structures = useQuery({
    queryKey: ["finance-structures", iid, refreshKey],
    queryFn: () => financeService.structures(iid),
  });

  const refresh = () => setRefreshKey((k) => k + 1);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Report tabs">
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

      {tab === "config" ? (
        <>
          <FeeHeadsTab
            iid={iid}
            heads={feeHeads.data ?? []}
            loading={feeHeads.isLoading}
            onChanged={refresh}
          />
          <StructuresTab
            iid={iid}
            structures={structures.data ?? []}
            heads={feeHeads.data ?? []}
            loading={structures.isLoading || feeHeads.isLoading}
            onChanged={refresh}
          />
        </>
      ) : null}

      {tab === "registers" ? (
        <AccountingRegistersTab
          iid={iid}
          onRefresh={refresh}
        />
      ) : null}

      {tab === "audit" ? (
        <AuditTrailTab
          iid={iid}
          onRefresh={refresh}
        />
      ) : null}
    </div>
  );
}