/** Fee Collection Desk (F2 /finance/collection): 3-tab operational workspace —
 * Collect Fee Desk (search → profile → allocation → printable receipt),
 * Recent Receipts & Cheque Clearance, Daily Counter Reconciliation.
 * Accepts an optional deep-linked studentId (?studentId= from /finance/dues). */
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { financeService, type PaymentReceipt, type StudentSearchRow } from "@/services/financeService";
import { CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import { StudentSearchBar } from "./StudentSearchBar";
import { StudentProfileCard } from "./StudentProfileCard";
import { PaymentAllocationForm } from "./PaymentAllocationForm";
import { ReceiptModal } from "./ReceiptModal";
import { ReceiptsTable } from "./ReceiptsTable";
import { CounterPanel } from "./CounterPanel";

const TABS = [
  { key: "collect", label: "Collect Fee Desk" },
  { key: "receipts", label: "Receipts & Cheque Clearance" },
  { key: "counter", label: "Daily Counter Reconciliation" },
] as const;

export function FinanceCollectionPage({ iid, campusName }: { iid: number; campusName: string }) {
  const [params] = useSearchParams();
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("collect");
  const [student, setStudent] = useState<StudentSearchRow | null>(null);
  const [receipt, setReceipt] = useState<PaymentReceipt | null>(null);
  const qc = useQueryClient();

  // Deep-link: /finance/collection?studentId=… (Collect Now from the dues page).
  useEffect(() => {
    const sid = Number(params.get("studentId") ?? 0);
    if (!sid || student?.member_id === sid) return;
    void financeService
      .searchStudents(iid, String(sid))
      .then((rows) => {
        const hit = rows.find((r) => r.member_id === sid) ?? null;
        if (hit) setStudent(hit);
      })
      .catch(() => undefined);
  }, [params, iid, student?.member_id]);

  const invoices = useQuery({
    queryKey: ["finance-invoices", iid, student?.member_id],
    queryFn: () => financeService.invoices(iid, undefined, student?.member_id),
    enabled: !!student,
  });

  const refreshInvoices = () =>
    void qc.invalidateQueries({ queryKey: ["finance-invoices", iid, student?.member_id] });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Collection desk tabs">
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

      {tab === "collect" ? (
        <div className="space-y-4">
          <StudentSearchBar iid={iid} onSelect={setStudent} />
          {student ? (
            invoices.isLoading ? (
              <CampusOsLoading label="Loading fee account…" />
            ) : (
              <>
                <StudentProfileCard iid={iid} student={student} invoices={invoices.data ?? []} />
                <PaymentAllocationForm
                  iid={iid}
                  student={student}
                  invoices={invoices.data ?? []}
                  onReceipt={setReceipt}
                  onPaid={refreshInvoices}
                />
              </>
            )
          ) : (
            <div className="rounded-xl bg-white p-8 text-center" style={{ border: "1px solid #e4e7ec" }}>
              <p className="text-sm text-ink-500">Search a student by Admission No, Name, Phone or Email to open their fee desk.</p>
            </div>
          )}
        </div>
      ) : null}

      {tab === "receipts" ? <ReceiptsTable iid={iid} /> : null}
      {tab === "counter" ? <CounterPanel iid={iid} /> : null}

      {receipt && student ? (
        <ReceiptModal
          student={student}
          receipt={receipt}
          invoices={invoices.data ?? []}
          campusName={campusName}
          onClose={() => setReceipt(null)}
        />
      ) : null}
    </div>
  );
}
