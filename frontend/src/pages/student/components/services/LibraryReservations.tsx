/** Book reservations: the student asks, the library desk marks it ready or issues the book. */
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark } from "lucide-react";
import { api } from "@/api/axios";
import { CampusOsError, CampusOsLoading, errorMessage, formatDate } from "@/components/institutions/CampusOsPrimitives";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface Reservation { id: number; book_title: string; author?: string | null; note?: string | null; status: string; staff_note?: string | null; created_at?: string | null }

const OPEN = ["PENDING", "READY"];
const HINT: Record<string, string> = { PENDING: "Waiting for the library desk", READY: "Ready to collect at the desk", FULFILLED: "Issued to you", REJECTED: "Not available", CANCELLED: "Cancelled" };

export function LibraryReservations({ iid }: { iid: number }) {
  const client = useQueryClient();
  const key = ["student-library-reservations", iid];
  const base = `/institutions/${iid}/student/library/reservations`;
  const q = useQuery({ queryKey: key, queryFn: async () => (await api.get<Reservation[]>(base)).data });
  const [form, setForm] = React.useState({ book_title: "", author: "", note: "" });
  const reserve = useMutation({
    mutationFn: async () => (await api.post(base, { book_title: form.book_title.trim(), author: form.author.trim() || null, note: form.note.trim() || null })).data,
    onSuccess: () => { setForm({ book_title: "", author: "", note: "" }); void client.invalidateQueries({ queryKey: key }); },
  });
  const cancel = useMutation({
    mutationFn: async (id: number) => (await api.post(`${base}/${id}/cancel`)).data,
    onSuccess: () => void client.invalidateQueries({ queryKey: key }),
  });
  const columns: DataTableColumn<Reservation>[] = [
    { key: "book_title", header: "Book", render: (r) => (<span><span className="font-medium text-ink-900">{r.book_title}</span>{r.author ? <span className="block text-xs text-ink-500">{r.author}</span> : null}</span>) },
    { key: "created_at", header: "Requested", className: "w-28", render: (r) => (r.created_at ? formatDate(r.created_at) : "—") },
    { key: "status", header: "Status", render: (r) => (<span><StatusBadge status={r.status} label={r.status.toLowerCase()} /><span className="block text-xs text-ink-500">{r.staff_note || HINT[r.status] || ""}</span></span>) },
    { key: "id", header: "", className: "w-24 text-right", render: (r) => (OPEN.includes(r.status) ? <Button type="button" size="sm" variant="outline" disabled={cancel.isPending} onClick={() => cancel.mutate(r.id)}>Cancel</Button> : null) },
  ];
  const rows = Array.isArray(q.data) ? q.data : [];

  return (
    <section className="space-y-3" aria-label="Book reservations">
      <h3 className="flex items-center gap-2 font-semibold text-ink-900"><Bookmark size={16} aria-hidden="true" /> Reserve a book</h3>
      <form className="grid gap-3 rounded-xl border border-ink-900/10 bg-white p-4 sm:grid-cols-[2fr_1.5fr_auto]" onSubmit={(e) => { e.preventDefault(); if (form.book_title.trim().length >= 2) reserve.mutate(); }}>
        <label className="text-sm">Book title<Input value={form.book_title} onChange={(e) => setForm({ ...form, book_title: e.target.value })} required minLength={2} maxLength={200} placeholder="e.g. Engineering Mathematics" /></label>
        <label className="text-sm">Author (optional)<Input value={form.author} onChange={(e) => setForm({ ...form, author: e.target.value })} maxLength={120} /></label>
        <Button type="submit" className="self-end" disabled={reserve.isPending}>{reserve.isPending ? "Reserving…" : "Reserve"}</Button>
        <label className="text-sm sm:col-span-3">Note for the library desk (optional)<Input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} maxLength={500} /></label>
        {reserve.isError ? <p role="alert" className="text-sm text-rose-600 sm:col-span-3">{errorMessage(reserve.error, "Could not reserve the book.")}</p> : null}
        {cancel.isError ? <p role="alert" className="text-sm text-rose-600 sm:col-span-3">{errorMessage(cancel.error, "Could not cancel the reservation.")}</p> : null}
      </form>
      {q.isLoading ? <CampusOsLoading label="Loading your reservations" /> : q.isError ? (
        <CampusOsError message={errorMessage(q.error, "Your reservations could not be loaded.")} retry={() => void q.refetch()} />
      ) : (
        <DataTable<Reservation> rows={rows} rowKey={(r) => r.id} columns={columns} emptyTitle="No reservations" emptyDescription="Reserve a book above and track it here." />
      )}
    </section>
  );
}
