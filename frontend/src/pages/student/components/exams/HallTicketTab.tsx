/** Hall ticket download. The server decides eligibility and its refusal reason is shown inline. */
import { useState } from "react";
import { CheckCircle, ShieldAlert } from "lucide-react";
import { CampusOsEmpty } from "@/components/institutions/CampusOsPrimitives";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { QueryBoundary } from "../academics/student-ui";
import { useTuition } from "../fees/fees-data";
import { inr } from "../fees/fees-helpers";
import { PdfButton } from "../fees/PdfButton";
import { useExamList } from "./exam-data";
import { fmtDate, text } from "./exam-helpers";

export function HallTicketTab({ iid }: { iid: number }) {
  const exams = useExamList(iid);
  const tuition = useTuition(iid);
  const [picked, setPicked] = useState("");
  const list = exams.data ?? [];
  const current = list.find((e) => String(e.id) === picked) ?? list[0];
  const due = (tuition.data?.assignments ?? []).reduce((acc, a) => acc + (Number.isFinite(a.balance) ? a.balance : 0), 0);
  const known = tuition.isSuccess;
  return (
    <QueryBoundary query={exams} label="your exams">
      {list.length === 0 || !current ? (
        <CampusOsEmpty title="No hall ticket yet" description="A hall ticket is available once an exam is scheduled for your batch." />
      ) : (
        <div className="space-y-4">
          <div className="max-w-xs">
            <label className="mb-1 block text-sm font-medium text-ink-700">Exam</label>
            <Select value={String(current.id)} onValueChange={setPicked}>
              <SelectTrigger><SelectValue placeholder="Select exam" /></SelectTrigger>
              <SelectContent>{list.map((e) => <SelectItem key={e.id} value={String(e.id)}>{e.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-ink-900/10 bg-white p-4">
              <p className="text-xs text-ink-500">Papers</p>
              <ul className="mt-1 space-y-0.5 text-sm text-ink-800">
                {current.papers.map((p) => <li key={p.id}>{text(p.subject)} · {fmtDate(p.starts_at)} · Room {text(p.room || null)}</li>)}
              </ul>
            </div>
            <div className="rounded-lg border border-ink-900/10 bg-white p-4">
              <p className="text-xs text-ink-500">Fee clearance (information)</p>
              {known ? (
                <p className={`mt-1 flex items-center gap-1.5 text-lg font-semibold ${due > 0 ? "text-amber-600" : "text-emerald-600"}`}>
                  {due > 0 ? <ShieldAlert size={18} /> : <CheckCircle size={18} />} {due > 0 ? `${inr(due)} outstanding` : "No dues"}
                </p>
              ) : (
                <p className="mt-1 text-sm text-ink-500">Fee status is unavailable right now.</p>
              )}
              <p className="mt-1 text-xs text-ink-600">Attendance and fee clearance are enforced by the exam office when the ticket is issued; if it is withheld the reason appears below.</p>
            </div>
          </div>
          <PdfButton path={`/institutions/${iid}/exams/${current.id}/hall-tickets/me/pdf`} filename={`hall-ticket-${current.id}.pdf`}>Download hall ticket</PdfButton>
        </div>
      )}
    </QueryBoundary>
  );
}
