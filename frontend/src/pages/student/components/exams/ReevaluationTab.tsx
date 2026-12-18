/** Re-evaluation requests: POST/GET student/reevaluation-requests. Shows "not available yet" while the route is missing. */
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/axios";
import { CampusOsError, CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { inr } from "../fees/fees-helpers";
import { useExamList, useReevaluations } from "./exam-data";
import { apiError, fmtDate, httpStatus } from "./exam-helpers";

export function ReevaluationTab({ iid }: { iid: number }) {
  const list = useReevaluations(iid);
  const exams = useExamList(iid);
  const client = useQueryClient();
  const [examId, setExamId] = useState("");
  const [subject, setSubject] = useState("");
  const [reason, setReason] = useState("");
  const published = (exams.data ?? []).filter((e) => e.status === "published");
  const exam = published.find((e) => String(e.id) === examId);
  const submit = useMutation({
    mutationFn: async () => (await api.post(`/institutions/${iid}/student/reevaluation-requests`, { exam_id: Number(examId), subject, reason: reason.trim() })).data,
    onSuccess: () => {
      setReason("");
      setSubject("");
      void client.invalidateQueries({ queryKey: ["student-reevaluations", iid] });
    },
  });
  const unavailable = list.isError && httpStatus(list.error) === 404;
  const valid = !!exam && subject !== "" && reason.trim().length >= 5;
  return (
    <div className="space-y-6">
      {unavailable ? (
        <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">Re-evaluation requests are not available yet. Please contact your exam office.</p>
      ) : (
        <>
          <form className="max-w-xl space-y-3 rounded-xl border border-ink-900/10 bg-white p-4" onSubmit={(e) => { e.preventDefault(); if (valid) submit.mutate(); }}>
            <h3 className="font-semibold text-ink-900">Request a re-evaluation</h3>
            <Select value={examId} onValueChange={(v) => { setExamId(v); setSubject(""); }}>
              <SelectTrigger aria-label="Exam"><SelectValue placeholder="Select exam" /></SelectTrigger>
              <SelectContent>{published.map((e) => <SelectItem key={e.id} value={String(e.id)}>{e.name}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={subject} onValueChange={setSubject} disabled={!exam}>
              <SelectTrigger aria-label="Subject"><SelectValue placeholder="Select subject" /></SelectTrigger>
              <SelectContent>{(exam?.papers ?? []).map((p) => <SelectItem key={p.id} value={p.subject}>{p.subject}</SelectItem>)}</SelectContent>
            </Select>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why should this paper be re-evaluated?" aria-label="Reason" rows={3} />
            {submit.isError && <p role="alert" className="text-sm text-rose-700">{apiError(submit.error, "Your request could not be submitted.")}</p>}
            {submit.isSuccess && <p role="status" className="text-sm text-emerald-700">Request submitted.</p>}
            <Button type="submit" disabled={!valid || submit.isPending}>{submit.isPending ? "Submitting" : "Submit request"}</Button>
          </form>
          {list.isLoading && <CampusOsLoading label="Loading your requests" />}
          {list.isError && <CampusOsError message={apiError(list.error, "Your requests could not be loaded.")} retry={() => void list.refetch()} />}
          {list.data && (list.data.length === 0 ? (
            <p className="text-sm text-ink-500">You have not raised any re-evaluation requests.</p>
          ) : (
            <ul className="divide-y divide-ink-900/5 rounded-lg border border-ink-900/10 bg-white text-sm">
              {list.data.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <span><b>{r.subject}</b> · {published.find((e) => e.id === r.exam_id)?.name ?? `Exam ${r.exam_id}`} · {fmtDate(r.created_at)}<br /><span className="text-ink-600">{r.reason}</span></span>
                  <span className="flex items-center gap-2">
                    {r.fee_amount !== null && <span className="tabular-nums text-ink-700">Fee {inr(r.fee_amount)}</span>}
                    <StatusBadge status={r.status.toLowerCase()} label={r.status.toLowerCase()} />
                  </span>
                </li>
              ))}
            </ul>
          ))}
        </>
      )}
    </div>
  );
}
