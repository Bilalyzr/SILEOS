/**
 * Finance workspace sub-pages (Phase F3): /finance/{collection, dues, invoices, scholarships}.
 * Expenses, reports remain as placeholders for F4+.
 * The dashboard lives in CampusRoleDashboard.
 */
import { usePermission } from "@/auth/rbac/usePermission";
import { WorkspaceFrame, useWorkspace } from "./workspace-helpers";
import { FinanceCollectionPage } from "@/pages/finance/components/collection/FinanceCollectionPage";
import { FinanceDuesPage } from "@/pages/finance/components/dues/FinanceDuesPage";
import { FinanceInvoicesPage } from "@/pages/finance/components/invoices/FinanceInvoicesPage";
import { FinanceScholarshipsPage } from "@/pages/finance/components/scholarships/FinanceScholarshipsPage";
import { FinanceExpenses } from "./FinanceExpenses"; // placeholder kept for F4
import { FinanceReports } from "./FinanceReports"; // placeholder kept for F4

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

export function FinanceInvoices() {
  const { role } = usePermission();
  const { ws, loading, campusName } = useWorkspace();
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="finance.fees.view"
      title="Invoices & billing"
      subtitle="All invoices, bulk term billing wizard, ad-hoc invoices & sync queue."
    >
      {ws ? <FinanceInvoicesPage iid={ws.institutionId} /> : null}
    </WorkspaceFrame>
  );
}

export function FinanceScholarships() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="finance.scholarships.view"
      title="Scholarships, concessions & refunds"
      subtitle="Schemes, maker-checker concessions, security deposits & refunds."
    >
      {ws ? <FinanceScholarshipsPage iid={ws.institutionId} /> : null}
    </WorkspaceFrame>
  );
}

// ---------------------------------------------------------------------------
// /finance/expenses — campus expenses & vendor payouts (TODO(api))
// ---------------------------------------------------------------------------
export function FinanceExpenses() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="finance.expenses.view"
      title="Expenses & vendor payouts"
      subtitle="Campus operating expenses and vendor payout tracking."
    >
      <div className="rounded-xl bg-white p-8 text-center" style={{ border: "1px solid #e4e7ec" }}>
        <p className="text-sm text-ink-500">Expenses & vendor payouts — F4 scope.</p>
      </div>
    </WorkspaceFrame>
  );
}

// ---------------------------------------------------------------------------
// /finance/reports — fee structures, sync summary, exports (TODO(api))
// ---------------------------------------------------------------------------
export function FinanceReports() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="finance.reports.export"
      title="Reports & exports"
      subtitle="Fee structures, hostel/transport fee sync summary and exports."
    >
      <div className="rounded-xl bg-white p-8 text-center" style={{ border: "1px solid #e4e7ec" }}>
        <p className="text-sm text-ink-500">Reports & exports — F4 scope.</p>
      </div>
    </WorkspaceFrame>
  );
}