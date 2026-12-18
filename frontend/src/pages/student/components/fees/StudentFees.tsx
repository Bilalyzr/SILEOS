/** /student/fees: tuition accounts (primary) merged with the finance ledger, online payment, receipts and statements. */
import { FileText, GraduationCap, Receipt, Wallet } from "lucide-react";
import { usePermission } from "@/auth/rbac/usePermission";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useWorkspace, WorkspaceFrame } from "@/pages/campus/workspace-helpers";
import { EmptyState, QueryBoundary } from "../academics/student-ui";
import { OpenInvoicesTab, ReceiptsTab, ScholarshipsTab } from "./FeesTables";
import { RebatesSection } from "./RebatesSection";
import { TuitionAccountCard } from "./TuitionAccountCard";
import { useFinance, useOnlineStatus, useRebates, useTuition } from "./fees-data";
import { inr, mergeTotals, type FeeTotals } from "./fees-helpers";
import { useCheckout } from "./useCheckout";

function Summary({ totals }: { totals: FeeTotals }) {
  const cards: Array<[string, string, string, string]> = [
    ["Total billed", inr(totals.billed), "text-ink-900", "After discounts and waivers"],
    ["Paid", inr(totals.paid), "text-emerald-600", "Receipted payments"],
    ["Balance due", inr(totals.balance), totals.balance > 0 ? "text-rose-600" : "text-emerald-600", totals.balance > 0 ? "Outstanding now" : "Nothing outstanding"],
    ["Active scholarships", String(totals.scholarshipCount), "text-blue-600", totals.scholarshipAmount > 0 ? `${inr(totals.scholarshipAmount)} in concessions` : "None on record"],
  ];
  return (
    <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map(([title, value, tone, detail]) => (
        <div key={title} className="rounded-lg border border-ink-900/10 bg-white p-4">
          <p className="text-xs text-ink-500">{title}</p>
          <p className={`text-2xl font-bold tabular-nums ${tone}`}>{value}</p>
          <p className="text-xs text-ink-500">{detail}</p>
        </div>
      ))}
    </div>
  );
}

function Body({ iid }: { iid: number }) {
  const tuition = useTuition(iid);
  const finance = useFinance(iid);
  const rebates = useRebates(iid);
  const status = useOnlineStatus(iid);
  const checkout = useCheckout(iid);
  const ready = status.data === true;
  const notReady = status.isSuccess && !ready;
  return (
    <QueryBoundary query={tuition} label="your fee accounts">
      {tuition.data && (
        <>
          <Summary totals={mergeTotals(tuition.data, finance.data)} />
          <Tabs defaultValue="accounts" className="w-full">
            <TabsList>
              <TabsTrigger value="accounts"><Wallet size={16} className="mr-2" /> Fee accounts</TabsTrigger>
              <TabsTrigger value="invoices"><FileText size={16} className="mr-2" /> Other invoices</TabsTrigger>
              <TabsTrigger value="receipts"><Receipt size={16} className="mr-2" /> Other receipts</TabsTrigger>
              <TabsTrigger value="scholarships"><GraduationCap size={16} className="mr-2" /> Scholarships and refunds</TabsTrigger>
            </TabsList>
            <TabsContent value="accounts" className="mt-4 space-y-4">
              {(notReady || status.isError) && (
                <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                  Online payment is not available right now{status.isError ? " (status could not be checked)" : ""}. Please pay at the finance desk; receipts appear here once posted.
                </p>
              )}
              {checkout.message && (
                <p role={checkout.message.tone === "error" ? "alert" : "status"} className={`rounded-lg border p-3 text-sm ${checkout.message.tone === "error" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>
                  {checkout.message.text}
                </p>
              )}
              {tuition.data.assignments.length === 0 ? (
                <EmptyState icon={<Wallet size={48} />} text="No tuition fee accounts have been assigned to you yet." />
              ) : (
                tuition.data.assignments.map((a) => (
                  <TuitionAccountCard key={a.id} iid={iid} account={a} online={{ ready, checking: status.isLoading }} busyKey={checkout.busyKey} onPay={(aid, inst, key) => void checkout.pay(aid, inst, key)} />
                ))
              )}
            </TabsContent>
            <TabsContent value="invoices" className="mt-4"><QueryBoundary query={finance} label="your invoices">{finance.data && <OpenInvoicesTab data={finance.data} />}</QueryBoundary></TabsContent>
            <TabsContent value="receipts" className="mt-4"><QueryBoundary query={finance} label="your receipts">{finance.data && <ReceiptsTab data={finance.data} />}</QueryBoundary></TabsContent>
            <TabsContent value="scholarships" className="mt-4 space-y-6">
              <QueryBoundary query={finance} label="your scholarships and refunds">{finance.data && <ScholarshipsTab data={finance.data} />}</QueryBoundary>
              <QueryBoundary query={rebates} label="your mess rebates">{rebates.data && <RebatesSection rows={rebates.data} />}</QueryBoundary>
            </TabsContent>
          </Tabs>
        </>
      )}
    </QueryBoundary>
  );
}

export function StudentFees() {
  const { ws, loading } = useWorkspace();
  const { role } = usePermission();
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission="finance.fees.view" title="My Fees" subtitle="Fee accounts, online payment, receipts, scholarships and finance clearance.">
      {ws && <Body iid={ws.institutionId} />}
    </WorkspaceFrame>
  );
}
