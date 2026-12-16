/**
 * Finance workspace sub-pages (Phase F2): /finance/{collection, dues}.
 * Invoices, scholarships, expenses, reports remain as placeholders for F3+.
 * The dashboard lives in CampusRoleDashboard.
 */
import { usePermission } from "@/auth/rbac/usePermission";
import { WorkspaceFrame, useWorkspace } from "./workspace-helpers";
import { FinanceCollectionPage } from "@/pages/finance/components/collection/FinanceCollectionPage";
import { FinanceDuesPage } from "@/pages/finance/components/dues/FinanceDuesPage";
import { FinanceInvoices } from "./FinanceInvoices"; // placeholder kept for F3
import { FinanceScholarships } from "./FinanceScholarships"; // placeholder kept for F3
import { FinanceExpenses } from "./FinanceExpenses"; // placeholder kept for F3
import { FinanceReports } from "./FinanceReports"; // placeholder kept for F3

export function FinanceCollection() {
  const { role } = usePermission();
  const { ws, loading, campusName } = useWorkspace();
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="finance.fees.collect"
      title="Fee collection desk"
      subtitle="Search a student, allocate payments, print receipts, close the counter."
    >
      {ws ? <FinanceCollectionPage iid={ws.institutionId} campusName={campusName} /> : null}
    </WorkspaceFrame>
  );
}

// ---------------------------------------------------------------------------
// /finance/invoices — invoices & receipts
// ---------------------------------------------------------------------------
export function FinanceInvoices() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="finance.fees.view"
      title="Invoices & receipts"
      subtitle="Generated invoices, receipts and printable statements."
    >
      <DataTable<Row>
        rows={[]}
        rowKey={(r) => Number(r.id)}
        emptyTitle="No invoices yet"
        emptyDescription="Invoices appear once fee accounts generate them."
        columns={[
          { key: "number", header: "Invoice" },
          { key: "student", header: "Student" },
          { key: "amount", header: "Amount" },
          { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status ?? "")} /> },
          { key: "print", header: "" },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

export function FinanceDues() {
  const { role } = usePermission();
  const { ws, loading, campusName } = useWorkspace();
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="finance.dues.view"
      title="Pending dues & defaulters"
      subtitle="Aging buckets, hostel/exam hold filters, Collect Now and Promise-to-Pay."
    >
      {ws ? <FinanceDuesPage iid={ws.institutionId} /> : null}
    </WorkspaceFrame>
  );
}

// ---------------------------------------------------------------------------
// /finance/scholarships — concessions & approvals (TODO(api))
// ---------------------------------------------------------------------------
export function FinanceScholarships() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const query = useQuery({
    queryKey: ["ws-scholarships", ws?.institutionId],
    queryFn: () => financeWorkspace.scholarships(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="finance.scholarships.view"
      title="Scholarships & concessions"
      subtitle="Concession requests and scholarship approvals."
      actions={<PendingBackendNotice apiMarker="financeWorkspace.scholarships" />}
    >
      <DataTable<Row>
        rows={query.data ?? []}
        rowKey={(r) => Number(r.id)}
        filters={[
          {
            key: "status", label: "Status",
            options: [
              { label: "Pending", value: "pending" },
              { label: "Approved", value: "approved" },
              { label: "Rejected", value: "rejected" },
            ],
            predicate: (row, value) => String(row.status ?? "").toLowerCase().includes(value),
          },
        ]}
        exportCsv={{ filename: `scholarships-${ws?.institutionId ?? "campus"}` }}
        emptyTitle="No scholarship records"
        emptyDescription="Awaiting the scholarships backend endpoint."
        columns={[
          { key: "student", header: "Student" },
          { key: "kind", header: "Type" },
          { key: "amount", header: "Amount" },
          { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status ?? "")} /> },
          {
            key: "actions", header: "",
            render: () => (
              <PermissionGate permission="finance.scholarships.manage">
                <Button variant="outline" size="sm">Approve</Button>
              </PermissionGate>
            ),
          },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

// ---------------------------------------------------------------------------
// /finance/expenses — campus expenses & vendor payouts (TODO(api))
// ---------------------------------------------------------------------------
export function FinanceExpenses() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const query = useQuery({
    queryKey: ["ws-expenses", ws?.institutionId],
    queryFn: () => financeWorkspace.expenses(ws!.institutionId),
    enabled: !!ws,
  });
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="finance.expenses.view"
      title="Expenses & vendor payouts"
      subtitle="Campus operating expenses and vendor payout tracking."
      actions={<PendingBackendNotice apiMarker="financeWorkspace.expenses" />}
    >
      <DataTable<Row>
        rows={query.data ?? []}
        rowKey={(r) => Number(r.id)}
        filters={[
          {
            key: "status", label: "Status",
            options: [
              { label: "Pending", value: "pending" },
              { label: "Paid", value: "paid" },
              { label: "Approved", value: "approved" },
            ],
            predicate: (row, value) => String(row.status ?? "").toLowerCase().includes(value),
          },
        ]}
        exportCsv={{ filename: `expenses-${ws?.institutionId ?? "campus"}` }}
        emptyTitle="No expense records"
        emptyDescription="Awaiting the expenses backend endpoint."
        columns={[
          { key: "date", header: "Date" },
          { key: "vendor", header: "Vendor" },
          { key: "category", header: "Category" },
          { key: "amount", header: "Amount" },
          { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status ?? "")} /> },
        ] as DataTableColumn<Row>[]}
      />
    </WorkspaceFrame>
  );
}

// ---------------------------------------------------------------------------
// /finance/reports — fee structures, sync summary, exports
// ---------------------------------------------------------------------------
export function FinanceReports() {
  const { role } = usePermission();
  const { ws } = useWorkspace();
  const summary = useQuery({
    queryKey: ["ws-summary", ws?.institutionId],
    queryFn: () => financeWorkspace.summary(ws!.institutionId),
    enabled: !!ws,
  });
  const totals = summary.data?.totals ?? {};
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={summary.isLoading}
      permission="finance.reports.export"
      title="Reports & exports"
      subtitle="Fee structures, hostel/transport fee sync summary and exports."
    >
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: "Assessed", value: totals.assessed ?? 0 },
          { label: "Collected", value: totals.paid ?? 0 },
          { label: "Outstanding", value: totals.outstanding ?? 0 },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-ink-900/10 bg-limestone-50 px-4 py-3">
            <p className="text-xs uppercase tracking-wider text-ink-500">{k.label}</p>
            <p className="text-xl font-semibold text-ink-900">{summary.data?.currency ?? "INR"} {k.value}</p>
          </div>
        ))}
      </div>
      <p className="mt-4">
        <a
          className="rounded-pill border border-ink-900/15 bg-limestone-50 px-4 py-2 text-sm font-medium text-ink-900 hover:bg-limestone-100"
          href={ws ? financeWorkspace.collectionCsvUrl(ws.institutionId) : "#"}
        >
          Download collection CSV
        </a>
      </p>
      <section className="mt-6" aria-label="Transport fleet sync">
        <h3 className="mb-3 font-semibold text-ink-900">Transport fleet sync</h3>
        {ws ? <FinanceFleetSync iid={ws.institutionId} /> : null}
      </section>
    </WorkspaceFrame>
  );
}
