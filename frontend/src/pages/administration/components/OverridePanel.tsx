/** One guarded action: find the target, say why, then confirm. */
import * as React from "react";
import toast from "react-hot-toast";
import { governanceApi } from "@/api/governance";
import { Button } from "@/components/ui/button";
import type { LookupHit } from "@/types/governance";
import { errorText } from "../people-access/shared";
import { OverrideConfirm } from "./OverrideConfirm";
import type { OverrideAction } from "./overrideActions";
import { TargetLookup } from "./TargetLookup";
import { CARD, FIELD } from "./ui";

export const MIN_REASON = 15;

export function OverridePanel({ action, onDone }: { action: OverrideAction; onDone: () => void }) {
  const [target, setTarget] = React.useState<LookupHit | null>(null);
  const [cycle, setCycle] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [confirming, setConfirming] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const needsCycle = action.type === "CLEARANCE_OVERRIDE";
  const ready = !!target && reason.trim().length >= MIN_REASON && (!needsCycle || !!cycle);

  const execute = async () => {
    if (!target || !ready) return;
    setPending(true);
    try {
      await governanceApi.executeOverride({ overrideType: action.type, targetId: target.id, reason: reason.trim(), ...(needsCycle ? { examCycleId: Number(cycle) } : {}) });
      toast.success(`${action.title}: done`);
      setTarget(null); setReason(""); setCycle("");
    } catch (error) {
      toast.error(errorText(error, "The override was refused."));
    } finally {
      setPending(false);
      setConfirming(false);
      onDone();
    }
  };

  return (
    <section className={`${CARD} space-y-2`}>
      <h3 className="font-semibold text-ink-900">{action.title}</h3>
      <p className="text-xs text-ink-600">{action.effect}</p>
      <TargetLookup kind={action.kind} label={action.search} selected={target} onSelect={(hit) => { setTarget(hit); setCycle(""); }} />
      {needsCycle && target ? (
        <select aria-label="Exam cycle" className={FIELD} value={cycle} onChange={(e) => setCycle(e.target.value)}>
          <option value="">Choose the exam cycle</option>
          {(target.cycles ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      ) : null}
      <textarea aria-label={`Justification for ${action.title}`} rows={2} maxLength={500} placeholder={`Justification (at least ${MIN_REASON} characters)`}
        className={FIELD} value={reason} onChange={(e) => setReason(e.target.value)} />
      <Button type="button" variant="outline" disabled={!ready} onClick={() => setConfirming(true)}>Review override</Button>
      <OverrideConfirm open={confirming} title={action.title} target={target?.label ?? ""} effect={action.effect} reason={reason.trim()} phrase={action.phrase}
        pending={pending} onConfirm={() => void execute()} onCancel={() => setConfirming(false)} />
    </section>
  );
}
