/** The student's library: their loans (returns are recorded at the library desk) and book reservations. */
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, BookOpen } from "lucide-react";
import { api } from "@/api/axios";
import { CampusOsError, CampusOsLoading, errorMessage, formatDate, formatMoney } from "@/components/institutions/CampusOsPrimitives";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { LibraryReservations } from "./LibraryReservations";

interface Borrow {
  id: number;
  book_title: string;
  isbn?: string | null;
  author?: string | null;
  issued_at: string;
  due_at: string;
  returned_at?: string | null;
  fine_amount?: number | null;
  status: string;
}

const COLUMNS: DataTableColumn<Borrow>[] = [
  { key: "book_title", header: "Book", render: (b) => (<span><span className="font-medium text-ink-900">{b.book_title || "Untitled"}</span>{b.author ? <span className="block text-xs text-ink-500">{b.author}</span> : null}</span>) },
  { key: "issued_at", header: "Issued", className: "w-28", render: (b) => formatDate(b.issued_at) },
  { key: "due_at", header: "Due", className: "w-28", render: (b) => formatDate(b.due_at) },
  { key: "returned_at", header: "Returned", className: "w-28", render: (b) => (b.returned_at ? formatDate(b.returned_at) : "Not yet") },
  { key: "fine_amount", header: "Fine", className: "w-24 text-right tabular-nums", render: (b) => formatMoney(Number(b.fine_amount) || 0) },
  { key: "status", header: "Status", className: "w-28", render: (b) => <StatusBadge status={b.status || "unknown"} label={(b.status || "unknown").toLowerCase()} /> },
];

export function LibraryTab({ iid }: { iid: number }) {
  const q = useQuery({
    queryKey: ["student-library", iid],
    queryFn: async () => (await api.get<Borrow[]>(`/institutions/${iid}/student/library`)).data,
  });
  if (q.isLoading) return <CampusOsLoading label="Loading your library loans" />;
  if (q.isError) return <CampusOsError message={errorMessage(q.error, "Your library loans could not be loaded.")} retry={() => void q.refetch()} />;
  const rows = Array.isArray(q.data) ? q.data : [];
  const overdue = rows.filter((b) => !b.returned_at && Number.isFinite(Date.parse(b.due_at)) && Date.parse(b.due_at) < Date.now());
  const fines = rows.reduce((sum, b) => sum + (Number.isFinite(Number(b.fine_amount)) ? Number(b.fine_amount) : 0), 0);
  return (
    <div className="space-y-6">
      {overdue.length > 0 || fines > 0 ? (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">
          <AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          <p>
            {overdue.length > 0 ? `${overdue.length} book${overdue.length === 1 ? " is" : "s are"} overdue. ` : ""}
            {fines > 0 ? `Fines recorded: ${formatMoney(fines)}. ` : ""}
            Please return books and clear fines at the library desk.
          </p>
        </div>
      ) : null}
      <p className="flex items-center gap-2 text-sm text-ink-600"><BookOpen size={16} aria-hidden="true" /> Books issued to you. Returns are recorded at the library desk.</p>
      <DataTable<Borrow> rows={rows} rowKey={(b) => b.id} columns={COLUMNS} emptyTitle="No library loans" emptyDescription="Books issued to you will appear here." />
      <LibraryReservations iid={iid} />
    </div>
  );
}
