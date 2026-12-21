import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusOps } from "@/api/campus-admin-ops";
import type { LibraryTxn } from "@/types/campus-ops";
import { Pills, inr, notify } from "../shared/kit";

type Filter = "open" | "overdue" | "returned";

/** Loans. A late return gets its fine worked out by the server; a student's fine becomes an invoice in Finance. */
export function LoansTable({ institutionId }: { institutionId: number }) {
  const qc = useQueryClient();
  const [filter, setFilter] = React.useState<Filter>("open");
  const query = useQuery({ queryKey: ["desk-loans", institutionId], queryFn: () => campusOps.loans(institutionId) });
  const all = query.data ?? [];
  const rows = all.filter((t) => (filter === "open" ? t.status !== "RETURNED" : filter === "overdue" ? t.status === "OVERDUE" : t.status === "RETURNED"));
  const back = useMutation({
    mutationFn: (id: number) => campusOps.returnBook(institutionId, id),
    onSuccess: (r) => {
      notify.ok(r.fine_amount > 0 ? `Returned with a fine of ${inr(r.fine_amount)}${r.fine_invoiced ? ", sent to Finance" : ""}` : "Returned");
      for (const k of ["desk-books", "desk-loans"]) void qc.invalidateQueries({ queryKey: [k, institutionId] });
    },
    onError: notify.fail,
  });
  const columns: DataTableColumn<LibraryTxn>[] = [
    { key: "book_title", header: "Book" }, { key: "borrower", header: "Borrower", render: (t) => <span>{t.borrower} <span className="text-xs text-ink-500">{t.borrower_role}</span></span> },
    { key: "due_on", header: "Due", render: (t) => <span className="tabular-nums">{t.due_on}</span> },
    { key: "fine_amount", header: "Fine", searchValue: () => "", render: (t) => <span className={`tabular-nums ${t.fine_amount > 0 ? "text-red-700" : ""}`}>{t.fine_amount > 0 ? `${inr(t.fine_amount)}${t.fine_invoiced ? " · invoiced" : ""}` : "—"}</span> },
    { key: "status", header: "Status", searchValue: (t) => t.status, render: (t) => <StatusBadge status={t.status === "OVERDUE" ? "overdue" : t.status === "RETURNED" ? "approved" : "open"} label={t.status === "OVERDUE" ? `Overdue ${t.days_overdue}d` : t.status.toLowerCase()} /> },
    { key: "actions", header: "", searchValue: () => "", render: (t) => t.status === "RETURNED" ? null : <PermissionGate permission="resources.library.manage"><Button size="sm" variant="outline" disabled={back.isPending} onClick={() => back.mutate(t.id)}>Return Book</Button></PermissionGate> },
  ];
  if (query.isError) return <CampusOsError message="Loans could not be loaded." retry={() => void query.refetch()} />;
  return (
    <div className="space-y-3">
      <Pills<Filter> value={filter} onChange={setFilter} items={[
        { key: "open", label: "On loan", count: all.filter((t) => t.status !== "RETURNED").length }, { key: "overdue", label: "Overdue", count: all.filter((t) => t.status === "OVERDUE").length }, { key: "returned", label: "Returned", count: all.filter((t) => t.status === "RETURNED").length }]} />
      <DataTable<LibraryTxn> columns={columns} rows={rows} loading={query.isLoading} rowKey={(t) => t.id} searchKeys={["book_title", "borrower"]} searchPlaceholder="Search loans…" emptyTitle="No loans here" emptyDescription="Issued books appear here until they are returned." />
    </div>
  );
}
