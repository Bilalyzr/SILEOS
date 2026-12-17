/** Filterable invoices table (Tab 1 of /finance/invoices) with Academic
 * Year, Term, Batch, Source Module, Status filters. Click opens DetailDrawer. */
import { DataTable, type DataTableColumn, type DataTableFilter } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { type StudentInvoice } from "@/services/financeService";
import { formatInr, SOURCE_MODULE_LABEL, invoiceTone } from "../finance-helpers";

export function InvoicesTable({
  iid,
  rows,
  onSelect,
}: {
  iid: number;
  rows: StudentInvoice[];
  onSelect: (invoice: StudentInvoice) => void;
}) {
  const academicYears = Array.from(new Set(rows.map((r) => r.academic_year))).sort().reverse();
  const terms = Array.from(new Set(rows.map((r) => r.term_label).filter(Boolean))).sort();
  const sources = Array.from(new Set(rows.map((r) => r.source_module))).sort();
  const statuses = Array.from(new Set(rows.map((r) => r.status))).sort();

  const columns: DataTableColumn<StudentInvoice>[] = [
    { key: "invoice_number", header: "Invoice" },
    { key: "academic_year", header: "Academic Year" },
    { key: "term_label", header: "Term" },
    {
      key: "student", header: "Student",
      render: (r) => `M-${r.student_member_id}`,
    },
    {
      key: "source_module", header: "Source",
      render: (r) => SOURCE_MODULE_LABEL[r.source_module] ?? r.source_module,
    },
    { key: "gross_amount", header: "Gross", render: (r) => <span className="tabular-nums">{formatInr(r.gross_amount)}</span> },
    { key: "concession_amount", header: "Concession", render: (r) => <span className="tabular-nums">{formatInr(r.concession_amount)}</span> },
    { key: "late_fee_amount", header: "Late Fee", render: (r) => <span className="tabular-nums">{formatInr(r.late_fee_amount)}</span> },
    { key: "net_payable", header: "Net Payable", render: (r) => <span className="tabular-nums">{formatInr(r.net_payable)}</span> },
    { key: "paid_amount", header: "Paid", render: (r) => <span className="tabular-nums">{formatInr(r.paid_amount)}</span> },
    { key: "balance_due", header: "Balance", render: (r) => <span className="tabular-nums">{formatInr(r.balance_due)}</span> },
    { key: "due_date", header: "Due Date" },
    {
      key: "status", header: "Status",
      render: (r) => <StatusBadge status={invoiceTone(r.status).toLowerCase()} label={r.status.replace("_", " ")} />,
    },
    {
      key: "actions", header: "",
      render: (r) => (
        <Button variant="outline" size="sm" onClick={() => onSelect(r)}>View</Button>
      ),
    },
  ];

  const filters: DataTableFilter<StudentInvoice>[] = [
    {
      key: "academic_year", label: "Academic Year",
      options: academicYears.map((y) => ({ label: y, value: y })),
      predicate: (row, value) => row.academic_year === value,
    },
    {
      key: "term_label", label: "Term",
      options: terms.map((t) => ({ label: t, value: t })),
      predicate: (row, value) => row.term_label === value,
    },
    {
      key: "source_module", label: "Source Module",
      options: sources.map((s) => ({ label: SOURCE_MODULE_LABEL[s] ?? s, value: s })),
      predicate: (row, value) => row.source_module === value,
    },
    {
      key: "status", label: "Status",
      options: statuses.map((s) => ({ label: s.replace("_", " "), value: s })),
      predicate: (row, value) => row.status === value,
    },
  ];

  return (
    <DataTable<StudentInvoice>
      rows={rows}
      loading={false}
      rowKey={(r) => r.id}
      searchKeys={["invoice_number"]}
      searchPlaceholder="Search invoice number…"
      filters={filters}
      exportCsv={{ filename: `invoices-${iid}` }}
      emptyTitle="No invoices"
      columns={columns}
    />
  );
}