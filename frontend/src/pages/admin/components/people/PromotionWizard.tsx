import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { campusAdmin } from "@/api/campus-admin-domain";
import type { PromotionResult } from "@/types/campus-admin";
import { Field, NativeSelect, Section, notify } from "../shared/kit";

/** Source batch → target batch. Tick the students to hold back (detained), preview, then promote. */
export function PromotionWizard({ institutionId }: { institutionId: number }) {
  const qc = useQueryClient();
  const [source, setSource] = React.useState("");
  const [target, setTarget] = React.useState("");
  const [detained, setDetained] = React.useState<number[]>([]);
  const [preview, setPreview] = React.useState<PromotionResult | null>(null);
  const batches = useQuery({ queryKey: ["desk-batches", institutionId], queryFn: () => campusAdmin.batches(institutionId) });
  const students = useQuery({ queryKey: ["desk-students", institutionId], queryFn: () => campusAdmin.students(institutionId) });
  const roster = (students.data ?? []).filter((s) => String(s.batch_id) === source && s.status !== "withdrawn");
  const body = (dry: boolean) => ({ source_batch_id: Number(source), target_batch_id: Number(target), exclude_member_ids: detained, dry_run: dry });
  const check = useMutation({ mutationFn: () => campusAdmin.promote(institutionId, body(true)), onSuccess: setPreview, onError: (e) => { setPreview(null); notify.fail(e); } });
  const go = useMutation({
    mutationFn: () => campusAdmin.promote(institutionId, body(false)),
    onSuccess: (r) => {
      notify.ok(`${r.moving} promoted to ${r.target}${r.detained ? `, ${r.detained} detained` : ""}`);
      setPreview(null); setDetained([]); setSource("");
      for (const k of ["desk-batches", "desk-students"]) void qc.invalidateQueries({ queryKey: [k, institutionId] });
    },
    onError: notify.fail,
  });
  const options = (batches.data ?? []).filter((b) => b.status === "ACTIVE").map((b) => ({ value: String(b.id), label: `${b.name} · ${b.academic_year} (${b.current_strength}${b.max_capacity ? `/${b.max_capacity}` : ""})` }));
  const toggle = (id: number) => { setPreview(null); setDetained((d) => (d.includes(id) ? d.filter((x) => x !== id) : [...d, id])); };
  const ready = source && target && source !== target;
  return (
    <div className="space-y-4 rounded-xl border border-ink-900/10 bg-white p-4">
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="From batch"><NativeSelect value={source} onChange={(v) => { setSource(v); setDetained([]); setPreview(null); }} placeholder="Select the source batch" options={options} /></Field>
        <Field label="To batch"><NativeSelect value={target} onChange={(v) => { setTarget(v); setPreview(null); }} placeholder="Select the target batch" options={options.filter((o) => o.value !== source)} /></Field>
      </div>
      {source ? (
        <Section title={`Students (${roster.length}). Tick anyone who is detained.`}>
          <ul className="grid max-h-56 gap-1 overflow-auto md:grid-cols-2">
            {roster.map((s) => (
              <li key={s.member_id}><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={detained.includes(s.member_id)} onChange={() => toggle(s.member_id)} />{s.name}<span className="font-mono text-xs text-ink-500">{s.roll_no}</span></label></li>
            ))}
            {roster.length === 0 ? <li className="text-sm text-ink-500">No students in this batch.</li> : null}
          </ul>
        </Section>
      ) : null}
      {preview ? <p className="rounded-md bg-limestone-100 p-3 text-sm" data-testid="promotion-preview"><b className="tabular-nums">{preview.moving}</b> will move to {preview.target}; <b className="tabular-nums">{preview.detained}</b> stay in {preview.source}.</p> : null}
      <PermissionGate permission="batches.promotions.view">
        <div className="flex gap-2">
          <Button variant="outline" disabled={!ready || check.isPending} onClick={() => check.mutate()}>Preview</Button>
          <Button disabled={!ready || !preview || preview.moving === 0 || go.isPending} onClick={() => go.mutate()}>{go.isPending ? "Promoting…" : "Promote students"}</Button>
        </div>
      </PermissionGate>
    </div>
  );
}
