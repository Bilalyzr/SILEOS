import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type MessRebate } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { errorMessage, formatDate } from "@/components/institutions/CampusOsPrimitives";
import { creditText, rebateDays } from "../mess-helpers";
import { todayLocal } from "./student-helpers";

/** Ask for a mess rebate for days away, and see how earlier requests went. Once approved, the amount is credited to your hostel fee. */
export function RebateForm({ iid, rebates, onSent }: { iid: number; rebates: readonly MessRebate[]; onSent: () => void }) {
  const [from, setFrom] = useState(todayLocal(1));
  const [to, setTo] = useState(todayLocal(3));
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const send = useMutation({
    mutationFn: () => hostelApi.requestRebate(iid, { from_date: from, to_date: to, reason: reason.trim() }),
    onSuccess: () => { toast.success("Rebate requested"); setReason(""); setError(""); onSent(); },
    onError: (cause) => setError(errorMessage(cause, "The rebate could not be requested.")),
  });
  const backwards = to < from;
  return (
    <section className="space-y-3 rounded-xl border border-ink-900/10 bg-white p-4" aria-label="Mess rebate">
      <h3 className="text-sm font-semibold text-ink-900">Mess rebate</h3>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!backwards) send.mutate(); }}>
        {error && <p role="alert" className="campus-error">{error}</p>}
        <div className="campus-form-grid">
          <label className="campus-form">From<input type="date" className="campus-select" required value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="campus-form">To<input type="date" className="campus-select" required value={to} onChange={(e) => setTo(e.target.value)} /></label>
        </div>
        {backwards && <p role="alert" className="campus-error">The last day must not be before the first day.</p>}
        <label className="campus-form">Reason<input className="campus-select" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        <Button type="submit" disabled={backwards || send.isPending}>{send.isPending ? "Sending…" : "Request rebate"}</Button>
      </form>
      {rebates.length > 0 && (
        <ul className="divide-y divide-ink-900/10 text-sm">
          {rebates.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>{formatDate(r.from_date)} to {formatDate(r.to_date)} <span className="text-ink-500">({rebateDays(r.from_date, r.to_date)} days)</span>{r.decision_note ? ` · ${r.decision_note}` : ""}{creditText(r) ? <span className={`block text-xs ${creditText(r)!.tone}`}>{creditText(r)!.text}</span> : null}</span>
              <StatusBadge status={r.status} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
