/** Gate passes waiting for this guardian: approve in one click, or decline with a reason. */
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { parentService } from "@/api/parent";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { Button } from "@/components/ui/button";
import type { GatePass, ParentChild } from "@/types/parent";
import { childKey } from "../context/ParentChildContext";
import { day } from "./parts";
import { passKind, awaitingConsent } from "./pass-labels";

export function ConsentQueue({ child, passes, allowed }: { child: ParentChild; passes: GatePass[]; allowed: boolean }) {
  const client = useQueryClient();
  const [declining, setDeclining] = useState<GatePass | null>(null);
  const [reason, setReason] = useState("");
  const decide = useMutation({
    mutationFn: ({ id, decision }: { id: number; decision: "VERIFIED" | "DECLINED" }) =>
      parentService.consent(child.student_id, id, decision, decision === "DECLINED" ? reason.trim() : "", child.institution_id),
    onSuccess: () => { setDeclining(null); setReason(""); },
    onSettled: () => client.invalidateQueries({ queryKey: ["parent-child", childKey(child)] }),
  });
  const waiting = passes.filter((p) => awaitingConsent(p));
  if (waiting.length === 0) return null;
  return (
    <section aria-label="Pending guardian consent" className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50 p-4">
      <h3 className="font-semibold text-amber-900">Waiting for your consent ({waiting.length})</h3>
      {!allowed && <p className="text-sm text-amber-900">The campus has not given you the right to approve gate passes. Ask the campus office.</p>}
      {decide.isError && <p role="alert" className="text-sm text-red-700">{errorMessage(decide.error, "Could not save your decision.")}</p>}
      {waiting.map((p) => (
        <article key={p.id} className="rounded-xl bg-white p-3 text-sm text-slate-700">
          <p className="font-semibold text-[#0F172A]">{passKind(p.kind)} · {p.destination || "Destination not given"}</p>
          <p className="tabular-nums">Out {day(p.leaves_at, "d MMM, h:mm a")} · Back {day(p.returns_at, "d MMM, h:mm a")}</p>
          <p>{p.reason}</p>
          {allowed && (
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate({ id: p.id, decision: "VERIFIED" })}>Verify &amp; Approve Consent</Button>
              <Button size="sm" variant="outline" disabled={decide.isPending} onClick={() => setDeclining(p)}>Decline</Button>
            </div>
          )}
        </article>
      ))}
      <ConfirmModal
        open={!!declining}
        title="Decline this gate pass?"
        confirmLabel="Decline pass"
        danger
        pending={decide.isPending}
        confirmDisabled={!reason.trim()}
        message={
          <label className="block">Reason for declining
            <textarea value={reason} maxLength={500} rows={3} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" />
          </label>
        }
        onConfirm={() => declining && decide.mutate({ id: declining.id, decision: "DECLINED" })}
        onCancel={() => { setDeclining(null); setReason(""); }}
      />
    </section>
  );
}
