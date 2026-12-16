/**
 * Finance workspace sub-pages (Phase 3): /finance/{collection, invoices, dues,
 * scholarships, expenses, reports}. The dashboard lives in CampusRoleDashboard.
 */
import { useQuery } from "@tanstack/react-query";
import { usePermission } from "@/auth/rbac/usePermission";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { WorkspaceFrame, PendingBackendNotice, useWorkspace } from "./workspace-helpers";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { financeWorkspace, type FeeAssignmentRow, type AgingRow } from "@/api/campus-workspaces";
import { Button } from "@/components/ui/button";
import { FinanceFleetSync } from "@/pages/transport/components/finance/FinanceFleetSync";

type Row = Record<string, unknown>;

// ---------------------------------------------------------------------------
// /finance/collection — fee payment desk
// ---------------------------------------------------------------------------
export function FinanceCollection() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const query = useQuery({
    queryKey: ["ws-assignments", ws?.institutionId],
    queryFn: () => financeWorkspace.assignments(ws!.institutionId),
    enabled: !!ws,
  });

  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="finance.fees.collect"
      title="Fee payment desk"
      subtitle="Record payments, verify cash and hand over receipts."
    >
      <DataTable<FeeAssignmentRow>
        rows={query.data ?? []}
        loading={query.isLoading}
        rowKey={(r) => r.id}
        searchKeys={["student_name", "student_email", "plan"]}
        searchPlaceholder="Search student, plan…"
        filters={[
          {
            key: "status", label: "Status",
            options: [
              { label: "Paid", value: "paid" },
              { label: "Partial", value: "partial" },
              { label: "Pending", value: "pending" },
            ],
            predicate: (row, value) => String(row.status ?? "").toLowerCase().includes(value),
          },
        ]}
        exportCsv={{ filename: `fee-accounts-${ws?.institutionId ?? "campus"}` }}
        emptyTitle="No fee accounts"
        columns={[
          { key: "student_name", header: "Student" },
          { key: "plan", header: "Plan" },
          { key: "total", header: "Total" },
          { key: "paid", header: "Paid" },
          { key: "outstanding", header: "Outstanding" },
          { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status ?? "")} /> },
          {
            key: "actions", header: "",
            render: (r) => (
              <PermissionGate permission="finance.fees.collect">
                <Button variant="outline" size="sm" onClick={() => void r}>Record</Button>
              </PermissionGate>
            ),
          },
        ] as DataTableColumn<FeeAssignmentRow>[]}
      />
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

// ---------------------------------------------------------------------------
// /finance/dues — pending dues with aging buckets + reminder action
// ---------------------------------------------------------------------------
export function FinanceDues() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  const query = useQuery({
    queryKey: ["ws-aging", ws?.institutionId],
    queryFn: () => financeWorkspace.aging(ws!.institutionId),
    enabled: !!ws,
  });

  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading || query.isLoading}
      permission="finance.dues.view"
      title="Pending dues"
      subtitle="Outstanding fee accounts by ageing bucket, with reminder actions."
    >
      <DataTable<AgingRow>
        rows={query.data ?? []}
        loading={query.isLoading}
        rowKey={(r, ) => Number(r.id ?? r.bucket)}
        searchKeys={["bucket"]}
        searchPlaceholder="Search bucket…"
        filters={[
          {
            key: "bucket", label: "Ageing",
            options: [{ label: "30 days", value: "30" }, { label: "60 days", value: "60" }, { label: "90+ days", value: "90" }],
            predicate: (row, value) => String(row.bucket ?? "").includes(value),
          },
        ]}
        exportCsv={{ filename: `pending-dues-${ws?.institutionId ?? "campus"}` }}
        emptyTitle="No outstanding dues"
        columns={[
          { key: "bucket", header: "Ageing bucket" },
          { key: "students", header: "Students" },
          { key: "amount", header: "Outstanding amount" },
          {
            key: "remind", header: "",
            render: () => (
              <PermissionGate permission="finance.reminders.manage">
                <Button variant="outline" size="sm">Send reminder</Button>
              </PermissionGate>
            ),
          },
        ] as DataTableColumn<AgingRow>[]}
      />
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
