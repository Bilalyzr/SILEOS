/** Scope toggle, four figures and the three fee tabs. */
import { useState } from "react";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ParentChild } from "@/types/parent";
import { useParentChild } from "../context/ParentChildContext";
import { useFeeScope } from "./useFeeScope";
import { Figure, inr, Skeleton } from "./parts";
import { PendingFeesTab } from "./PendingFeesTab";
import { ReceiptsTab } from "./ReceiptsTab";
import { ReliefTab } from "./ReliefTab";

export function FeesWorkspace({ child }: { child: ParentChild }) {
  const eligible = useParentChild().children.filter((c) => !c.suspended && c.modules.finance);
  const [everyone, setEveryone] = useState(false);
  const { money, ready, isError, retry } = useFeeScope(everyone ? eligible : [child]);
  const sum = (pick: (m: (typeof money)[number]) => number) => inr.format(money.reduce((total, m) => total + pick(m), 0));
  return (
    <div className="space-y-4">
      {eligible.length > 1 && (
        <div role="group" aria-label="Fee scope" className="inline-flex rounded-full border border-slate-200 bg-white p-1 text-sm">
          {[["Active Child Only", false], ["All Children (Consolidated)", true]].map(([label, value]) => (
            <button key={String(label)} type="button" aria-pressed={everyone === value} onClick={() => setEveryone(value as boolean)}
              className="rounded-full px-4 py-1.5 aria-pressed:bg-[#0F172A] aria-pressed:text-white">
              {label}
            </button>
          ))}
        </div>
      )}
      {isError ? (
        <CampusOsError message="Could not load the fee records." retry={retry} />
      ) : !ready ? (
        <Skeleton />
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Figure label="Total Billed" value={sum((m) => m.fees.totals.billed)} />
            <Figure label="Total Paid" value={sum((m) => m.fees.totals.paid)} />
            <Figure label="Balance Due" value={sum((m) => m.fees.totals.balance)} warn={money.some((m) => m.fees.totals.overdue > 0)} />
            <Figure label="Active Scholarships/Rebates" value={sum((m) => m.statement.relief)} />
          </dl>
          <Tabs defaultValue="pending">
            <TabsList className="h-auto flex-wrap">
              <TabsTrigger value="pending">Pending Invoices & Pay Now</TabsTrigger>
              <TabsTrigger value="receipts">Payment Receipts & Ledger</TabsTrigger>
              <TabsTrigger value="relief">Scholarships, Rebates & Refunds</TabsTrigger>
            </TabsList>
            <TabsContent value="pending" className="mt-4"><PendingFeesTab money={money} /></TabsContent>
            <TabsContent value="receipts" className="mt-4"><ReceiptsTab money={money} /></TabsContent>
            <TabsContent value="relief" className="mt-4"><ReliefTab money={money} /></TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
