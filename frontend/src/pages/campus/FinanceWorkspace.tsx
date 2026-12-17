/**
 * Finance workspace sub-pages (Phase F4): /finance/{collection, dues, invoices, scholarships, expenses, reports}.
 * The dashboard lives in CampusRoleDashboard.
 */
import { usePermission } from "@/auth/rbac/usePermission";
import { WorkspaceFrame, useWorkspace } from "./workspace-helpers";
import { FinanceCollectionPage } from "@/pages/finance/components/collection/FinanceCollectionPage";
import { FinanceDuesPage } from "@/pages/finance/components/dues/FinanceDuesPage";
import { FinanceInvoicesPage } from "@/pages/finance/components/invoices/FinanceInvoicesPage";
import { FinanceScholarshipsPage } from "@/pages/finance/components/scholarships/FinanceScholarshipsPage";
import { ExpensesPage } from "@/pages/finance/components/expenses/ExpensesPage";
import { ReportsPage } from "@/pages/finance/components/reports/ReportsPage";

export function FinanceCollection() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="finance.fees.collect"
      title="Fee collection desk"
      subtitle="Search a student, allocate payments, print receipts, close the counter."
    >
      {ws ? <FinanceCollectionPage iid={ws.institutionId} campusName={ws.institutionName} /> : null}
    </WorkspaceFrame>
  );
}

export function FinanceDues() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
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
  const { ws, loading } = useWorkspace();
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="finance.invoices.view"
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

export function FinanceExpenses() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="finance.expenses.view"
      title="Expenses & vendor payouts"
      subtitle="Expense ledger, vendors directory, cross-module cost feed & petty cash."
    >
      {ws ? <ExpensesPage iid={ws.institutionId} /> : null}
    </WorkspaceFrame>
  );
}

export function FinanceReports() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  return (
    <WorkspaceFrame
      role={role} ws={ws} loading={loading}
      permission="finance.reports.export"
      title="Fee structures & financial reports"
      subtitle="Fee heads/structures config, accounting registers, compliance audit trail."
    >
      {ws ? <ReportsPage iid={ws.institutionId} /> : null}
    </WorkspaceFrame>
  );
}