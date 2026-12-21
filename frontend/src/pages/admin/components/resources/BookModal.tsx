import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { GlassDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { campusOps } from "@/api/campus-admin-ops";
import type { Book } from "@/types/campus-ops";
import { Field, TextInput, notify } from "../shared/kit";

const BLANK = { isbn: "", title: "", author: "", category: "", total_copies: "1", shelf_code: "" };

export function BookModal({ institutionId, book, open, onClose }: { institutionId: number; book: Book | null; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = React.useState(BLANK);
  React.useEffect(() => { if (open) setForm(book ? { isbn: book.isbn, title: book.title, author: book.author, category: book.category, total_copies: String(book.total_copies), shelf_code: book.shelf_code } : BLANK); }, [open, book]);
  const set = (k: keyof typeof BLANK) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["desk-books", institutionId] }); onClose(); };
  const save = useMutation({ mutationFn: () => campusOps.saveBook(institutionId, { ...form, total_copies: Number(form.total_copies) }, book?.id), onSuccess: () => { notify.ok("Book saved"); refresh(); }, onError: notify.fail });
  const remove = useMutation({ mutationFn: () => campusOps.deleteBook(institutionId, book!.id), onSuccess: () => { notify.ok("Book removed"); refresh(); }, onError: notify.fail });
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && onClose()} title={book ? "Edit book" : "Add book"}
      actions={<>
        {book ? <Button variant="outline" disabled={remove.isPending} onClick={() => remove.mutate()}>Delete</Button> : null}
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button disabled={!form.title.trim() || Number(form.total_copies) < 1 || save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Saving…" : "Save book"}</Button>
      </>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Title"><TextInput value={form.title} onChange={set("title")} /></Field>
        <Field label="Author"><TextInput value={form.author} onChange={set("author")} /></Field>
        <Field label="ISBN"><TextInput value={form.isbn} onChange={set("isbn")} /></Field>
        <Field label="Category"><TextInput value={form.category} onChange={set("category")} /></Field>
        <Field label="Total copies" hint={book ? `${book.on_loan} on loan` : undefined}><TextInput type="number" min={1} value={form.total_copies} onChange={set("total_copies")} /></Field>
        <Field label="Shelf"><TextInput value={form.shelf_code} onChange={set("shelf_code")} /></Field>
      </div>
    </GlassDialog>
  );
}
