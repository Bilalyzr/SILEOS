import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { campusOps } from "@/api/campus-admin-ops";
import { Field, NativeSelect, TextInput, notify } from "../shared/kit";

/** Issue Book: a title with copies free, to a student or a teacher. It appears on the borrower's own Library page at once. */
export function IssueForm({ institutionId }: { institutionId: number }) {
  const qc = useQueryClient();
  const [book, setBook] = React.useState("");
  const [who, setWho] = React.useState("");
  const [days, setDays] = React.useState("14");
  const books = useQuery({ queryKey: ["desk-books", institutionId], queryFn: () => campusOps.books(institutionId) });
  const students = useQuery({ queryKey: ["desk-students", institutionId], queryFn: () => campusOps.students(institutionId) });
  const staff = useQuery({ queryKey: ["desk-staff", institutionId], queryFn: () => campusOps.staff(institutionId) });
  const borrowers = [
    ...(students.data ?? []).map((s) => ({ value: String(s.member_id), label: `${s.name} · student` })),
    ...(staff.data ?? []).filter((t) => t.member_role === "teacher").map((t) => ({ value: String(t.id), label: `${t.name} · teacher` })),
  ];
  const issue = useMutation({
    mutationFn: () => campusOps.issue(institutionId, { book_id: Number(book), borrower_member_id: Number(who), days: Number(days) || 14 }),
    onSuccess: (r) => { notify.ok(`Issued. Due ${r.due_on}`); setBook(""); setWho(""); for (const k of ["desk-books", "desk-loans"]) void qc.invalidateQueries({ queryKey: [k, institutionId] }); },
    onError: notify.fail,
  });
  return (
    <form className="grid items-end gap-3 rounded-xl border border-ink-900/10 bg-white p-4 md:grid-cols-[2fr_2fr_6rem_auto]" onSubmit={(e) => { e.preventDefault(); issue.mutate(); }} aria-label="Issue book">
      <Field label="Book"><NativeSelect value={book} onChange={setBook} placeholder="Select a book" options={(books.data ?? []).filter((b) => b.available_copies > 0).map((b) => ({ value: String(b.id), label: `${b.title} (${b.available_copies} free)` }))} /></Field>
      <Field label="Borrower"><NativeSelect value={who} onChange={setWho} placeholder="Select a student or teacher" options={borrowers} /></Field>
      <Field label="Days"><TextInput type="number" min={1} max={90} value={days} onChange={(e) => setDays(e.target.value)} /></Field>
      <Button type="submit" disabled={!book || !who || issue.isPending}>{issue.isPending ? "Issuing…" : "Issue Book"}</Button>
    </form>
  );
}
