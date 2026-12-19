/** Intervention drawer: log a mentor intervention for an at-risk student and manage that student's existing ones. */
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { Field } from "../courses/Fields";
import { createIntervention, progressKeys } from "./progress-api";
import { formatDate, todayIso, validateIntervention, type InterventionForm } from "./progress-helpers";
import type { AtRiskStudent, Intervention } from "./progress-types";
import { StatusButtons } from "./StatusButtons";

const area = "w-full rounded-lg border border-ink-900/15 bg-white px-3 py-2 text-sm text-ink-900 focus:outline-none focus:ring-2 focus:ring-copper-500";

interface Props { iid: number; student: AtRiskStudent | null; interventions: readonly Intervention[]; onClose: () => void }

export function InterventionDrawer({ iid, student, interventions, onClose }: Props) {
  const client = useQueryClient();
  const [form, setForm] = useState<InterventionForm>({ reason: "", notes: "", plan: "", followUp: "" });
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (student) { setTouched(false); setForm({ reason: student.risk_reasons.join("; "), notes: "", plan: "", followUp: "" }); }
  }, [student]);

  const errors = validateIntervention(form);
  const invalid = Object.values(errors).some(Boolean);
  const set = (k: keyof InterventionForm, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const mine = interventions.filter((i) => i.student_member_id === student?.member_id);

  const save = useMutation({
    mutationFn: () => createIntervention(iid, {
      student_member_id: student!.member_id, trigger_reason: form.reason.trim(), notes: form.notes.trim(),
      action_plan: form.plan.trim(), follow_up_on: form.followUp || null,
    }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: progressKeys.interventions(iid) });
      void client.invalidateQueries({ queryKey: ["teacher-progress", iid] });
      onClose();
    },
  });

  return (
    <DetailDrawer open={student !== null} onClose={onClose} title={student ? `Log intervention · ${student.name}` : "Log intervention"}>
      <form className="space-y-3" noValidate onSubmit={(e) => { e.preventDefault(); setTouched(true); if (!invalid) save.mutate(); }}>
        <Field label="Trigger reason" error={touched ? errors.reason : ""}><Input value={form.reason} maxLength={200} onChange={(e) => set("reason", e.target.value)} /></Field>
        <Field label="Counselling notes" error={touched ? errors.notes : ""}><textarea className={area} rows={3} maxLength={4000} value={form.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
        <p className="rounded-md bg-sky-50 px-3 py-2 text-xs text-sky-800">The student sees this trigger, your notes, the action plan and the follow-up date on their Progress page.</p>
        <Field label="Action plan" error={touched ? errors.plan : ""}><textarea className={area} rows={3} maxLength={4000} value={form.plan} onChange={(e) => set("plan", e.target.value)} /></Field>
        <Field label="Follow-up date" error={touched ? errors.followUp : ""}><Input type="date" min={todayIso()} value={form.followUp} onChange={(e) => set("followUp", e.target.value)} /></Field>
        {save.isError ? <p role="alert" className="text-sm text-rose-600">{errorMessage(save.error, "Could not save the intervention.")}</p> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Cancel</Button>
          <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save intervention"}</Button>
        </div>
      </form>
      {mine.length ? (
        <section className="mt-6 space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-500">Existing interventions</h3>
          <ul className="space-y-2" aria-label="Existing interventions">
            {mine.map((i) => (
              <li key={i.id} className="space-y-2 rounded-lg border border-ink-900/10 bg-white px-3 py-2 text-sm">
                <p className="font-medium text-ink-900">{i.trigger_reason}</p>
                <p className="text-xs text-ink-500">Plan: {i.action_plan}{i.follow_up_on ? ` · Follow-up ${formatDate(i.follow_up_on)}` : ""}</p>
                <StatusButtons iid={iid} item={i} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </DetailDrawer>
  );
}
