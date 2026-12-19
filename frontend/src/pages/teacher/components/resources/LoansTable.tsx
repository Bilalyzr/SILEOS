/** "Currently borrowed" table with an overdue indicator. */
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { formatDay } from "./resources-helpers";
import type { Loan } from "./resources-types";

const columns: DataTableColumn<Loan>[] = [
  { key: "book_title", header: "Title", render: (l) => <span className="font-medium text-ink-900">{l.book_title}</span> },
  { key: "author", header: "Author", render: (l) => l.author || "—" },
  { key: "issued_at", header: "Issued", className: "tabular-nums", render: (l) => formatDay(l.issued_at) },
  { key: "due_at", header: "Due", className: "tabular-nums", render: (l) => formatDay(l.due_at) },
  { key: "overdue", header: "Status", className: "w-44", render: (l) => (l.overdue
    ? <span className="rounded-pill bg-rose-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-rose-700">Overdue by {l.days_overdue} {l.days_overdue === 1 ? "day" : "days"}</span>
    : <span className="text-xs text-emerald-700">On time</span>) },
];

export function LoansTable({ loans }: { loans: readonly Loan[] }) {
  return (
    <section className="space-y-2" aria-label="Currently borrowed">
      <h2 className="text-base font-semibold text-ink-900">Currently borrowed</h2>
      <DataTable<Loan> rows={loans} rowKey={(l) => l.id} columns={columns} emptyTitle="Nothing borrowed" emptyDescription="Books you borrow from the library show up here." />
    </section>
  );
}
