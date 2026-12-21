import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { campusAcademics } from "@/api/campus-admin-academics";
import { Field, Section, TextInput, notify } from "../shared/kit";
import { ScoreChart } from "./ScoreChart";

/** A submitted marks sheet: pass %, average and distribution, then Approve or Unlock for Teacher Revision (with a remark). */
export function SheetDrawer({ institutionId, paperId, cycleId, onClose }: { institutionId: number; paperId: number | null; cycleId: number; onClose: () => void }) {
  const qc = useQueryClient();
  const [remark, setRemark] = React.useState("");
  const query = useQuery({ queryKey: ["desk-sheet", institutionId, paperId], queryFn: () => campusAcademics.sheet(institutionId, paperId as number), enabled: paperId !== null });
  const done = () => { setRemark(""); void qc.invalidateQueries({ queryKey: ["desk-moderation", institutionId, cycleId] }); void qc.invalidateQueries({ queryKey: ["desk-sheet", institutionId, paperId] }); void qc.invalidateQueries({ queryKey: ["desk-preview", institutionId, cycleId] }); };
  const approve = useMutation({ mutationFn: () => campusAcademics.approveSheet(institutionId, paperId as number), onSuccess: () => { notify.ok("Sheet approved"); done(); onClose(); }, onError: notify.fail });
  const unlock = useMutation({ mutationFn: () => campusAcademics.unlockSheet(institutionId, paperId as number, remark.trim()), onSuccess: () => { notify.ok("Unlocked for the teacher to revise"); done(); onClose(); }, onError: notify.fail });
  const s = query.data;
  return (
    <DetailDrawer open={paperId !== null} onClose={onClose} title={s ? `${s.course} · ${s.exam}` : "Marks sheet"}>
      {!s ? <p className="text-sm text-ink-500">{query.isError ? "Could not load this sheet." : "Loading…"}</p> : (
        <div className="space-y-5">
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-ink-500">Pass percentage</dt><dd className="text-2xl font-semibold tabular-nums" data-testid="pass-pct">{s.stats.pass_pct}%</dd></div>
            <div><dt className="text-ink-500">Class average</dt><dd className="text-2xl font-semibold tabular-nums" data-testid="class-average">{s.stats.average} <span className="text-sm font-normal text-ink-500">/ {s.max_marks}</span></dd></div>
            <div><dt className="text-ink-500">Highest · Lowest</dt><dd className="tabular-nums">{s.stats.highest} · {s.stats.lowest}</dd></div>
            <div><dt className="text-ink-500">Present · Absent</dt><dd className="tabular-nums">{s.stats.present} · {s.stats.absent}</dd></div>
          </dl>
          <Section title="Score distribution"><ScoreChart bands={s.stats.distribution} /></Section>
          <PermissionGate permission="exams.results.publish">
            {s.state === "SUBMITTED_LOCKED" || s.state === "APPROVED" ? (
              <Section title="Decision">
                <Field label="Remark" hint="Required to unlock: the teacher sees why."><TextInput value={remark} onChange={(e) => setRemark(e.target.value)} /></Field>
                <div className="flex gap-2">
                  {s.state === "SUBMITTED_LOCKED" ? <Button disabled={approve.isPending} onClick={() => approve.mutate()}>Approve Sheet</Button> : null}
                  <Button variant="outline" disabled={remark.trim().length < 5 || unlock.isPending} onClick={() => unlock.mutate()}>Unlock for Teacher Revision</Button>
                </div>
              </Section>
            ) : <p className="text-sm text-ink-500">The teacher has not submitted this sheet yet.</p>}
          </PermissionGate>
        </div>
      )}
    </DetailDrawer>
  );
}
