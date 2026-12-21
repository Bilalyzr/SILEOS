import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusOps } from "@/api/campus-admin-ops";
import type { Book } from "@/types/campus-ops";
import { Section } from "../shared/kit";
import { BookModal } from "./BookModal";

export function CatalogPanel({ institutionId }: { institutionId: number }) {
  const [editing, setEditing] = React.useState<Book | "new" | null>(null);
  const query = useQuery({ queryKey: ["desk-books", institutionId], queryFn: () => campusOps.books(institutionId) });
  const columns: DataTableColumn<Book>[] = [
    { key: "isbn", header: "ISBN", render: (b) => <span className="font-mono">{b.isbn || "—"}</span> }, { key: "title", header: "Title" }, { key: "author", header: "Author" }, { key: "category", header: "Category" },
    { key: "total_copies", header: "Total", render: (b) => <span className="tabular-nums">{b.total_copies}</span> },
    { key: "available_copies", header: "Available", searchValue: () => "", render: (b) => <span className={`tabular-nums ${b.available_copies === 0 ? "text-red-700" : ""}`}>{b.available_copies}</span> },
  ];
  if (query.isError) return <CampusOsError message="The catalogue could not be loaded." retry={() => void query.refetch()} />;
  return (
    <Section title="Book catalogue" action={<PermissionGate permission="resources.library.manage"><Button size="sm" onClick={() => setEditing("new")}>Add book</Button></PermissionGate>}>
      <DataTable<Book> columns={columns} rows={query.data ?? []} loading={query.isLoading} rowKey={(b) => b.id} onRowClick={setEditing} searchKeys={["title", "author", "isbn", "category"]} searchPlaceholder="Search the catalogue…" emptyTitle="No books yet" emptyDescription="Add the first book. Teachers can search this catalogue." />
      <BookModal institutionId={institutionId} book={editing === "new" ? null : editing} open={editing !== null} onClose={() => setEditing(null)} />
    </Section>
  );
}
