/** Catalogue search (titles the library has lent before) and the free-text reserve form. */
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { Field } from "../courses/Fields";
import { keys, reserveBook, searchCatalog } from "./resources-api";
import type { ReserveBody } from "./resources-types";

export function ReserveSection({ iid }: { iid: number }) {
  const client = useQueryClient();
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [form, setForm] = useState({ title: "", author: "", note: "" });
  const [touched, setTouched] = useState(false);
  const [done, setDone] = useState("");

  useEffect(() => { const t = setTimeout(() => setTerm(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  const hits = useQuery({ queryKey: keys.catalog(iid, term), queryFn: () => searchCatalog(iid, term), enabled: term.length >= 2 });
  const reserve = useMutation({
    mutationFn: (b: ReserveBody) => reserveBook(iid, b),
    onSuccess: (_r, b) => { setDone(`Reserved “${b.book_title}”.`); setForm({ title: "", author: "", note: "" }); setTouched(false); void client.invalidateQueries({ queryKey: keys.library(iid) }); },
    onError: () => setDone(""),
  });
  const submit = (b: ReserveBody) => { setDone(""); reserve.mutate(b); };

  return (
    <section className="grid gap-5 lg:grid-cols-2" aria-label="Reserve a book">
      <div className="space-y-2">
        <h2 className="text-base font-semibold text-ink-900">Find a title</h2>
        <Field label="Search titles the library has lent before" hint="Type at least 2 characters."><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title or author" /></Field>
        {hits.isError ? <p role="alert" className="text-sm text-rose-600">{errorMessage(hits.error, "Search failed.")}</p> : null}
        {term.length >= 2 && hits.data && !hits.data.length ? <p className="text-sm text-ink-600">No matches. Reserve it by typing the title on the right.</p> : null}
        <ul className="space-y-1">
          {(hits.data ?? []).map((h, i) => (
            <li key={`${h.book_title}-${i}`} className="flex items-center gap-2 rounded-lg border border-ink-900/10 bg-white px-3 py-2 text-sm">
              <span className="min-w-0 flex-1"><span className="font-medium text-ink-900">{h.book_title}</span>{h.author ? <span className="text-ink-600"> · {h.author}</span> : null}</span>
              <Button type="button" size="sm" variant="outline" aria-label={`Reserve ${h.book_title}`} disabled={reserve.isPending} onClick={() => submit({ book_title: h.book_title, author: h.author || undefined })}>Reserve</Button>
            </li>
          ))}
        </ul>
      </div>
      <form className="space-y-2" noValidate onSubmit={(e) => { e.preventDefault(); setTouched(true); if (form.title.trim()) submit({ book_title: form.title.trim(), author: form.author.trim() || undefined, note: form.note.trim() || undefined }); }}>
        <h2 className="text-base font-semibold text-ink-900">Reserve any title</h2>
        <Field label="Book title" error={touched && !form.title.trim() ? "Enter a title" : ""}><Input value={form.title} maxLength={200} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} /></Field>
        <Field label="Author (optional)"><Input value={form.author} maxLength={200} onChange={(e) => setForm((f) => ({ ...f, author: e.target.value }))} /></Field>
        <Field label="Note (optional)"><Input value={form.note} maxLength={500} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} /></Field>
        {reserve.isError ? <p role="alert" className="text-sm text-rose-600">{errorMessage(reserve.error, "Could not reserve this title.")}</p> : null}
        {done ? <p role="status" className="text-sm text-emerald-700">{done}</p> : null}
        <Button type="submit" disabled={reserve.isPending}>{reserve.isPending ? "Reserving…" : "Reserve title"}</Button>
      </form>
    </section>
  );
}
