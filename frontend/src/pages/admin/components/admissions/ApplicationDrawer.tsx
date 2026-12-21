import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { campusAdmin } from "@/api/campus-admin-domain";
import type { DeskApplication } from "@/types/campus-admin";
import { Field, Section, TextInput, inr, notify } from "../shared/kit";
import { DocumentList } from "./DocumentList";
import { EnrollModal } from "./EnrollModal";
import { STAGE_LABEL } from "./stages";

export function ApplicationDrawer({ institutionId, applicationId, onClose }: { institutionId: number; applicationId: number | null; onClose: () => void }) {
  const qc = useQueryClient();
  const key = ["desk-application", institutionId, applicationId];
  const query = useQuery({ queryKey: key, queryFn: () => campusAdmin.application(institutionId, applicationId as number), enabled: applicationId !== null });
  const [score, setScore] = React.useState("");
  const [fee, setFee] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [enrolling, setEnrolling] = React.useState(false);
  const app = query.data;
  const refresh = (next: DeskApplication) => {
    qc.setQueryData(key, next);
    void qc.invalidateQueries({ queryKey: ["desk-applications", institutionId] });
  };
  const run = useMutation({ mutationFn: (fn: () => Promise<DeskApplication>) => fn(), onSuccess: refresh, onError: notify.fail });
  const id = applicationId as number;
  const closed = !app || app.stage === "ENROLLED" || app.stage === "REJECTED";
  return (
    <>
      <DetailDrawer
        open={applicationId !== null} onClose={onClose} title={app ? `${app.applicant_name} · ${app.application_no}` : "Application"}
        footer={app?.can_enroll ? <PermissionGate permission="admissions.enrollment.manage"><Button onClick={() => setEnrolling(true)}>Enroll Student</Button></PermissionGate> : undefined}
      >
        {!app ? <p className="text-sm text-ink-500">{query.isError ? "Could not load this application." : "Loading…"}</p> : (
          <div className="space-y-5">
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <div><dt className="text-ink-500">Stage</dt><dd className="font-medium">{STAGE_LABEL[app.stage]}</dd></div>
              <div><dt className="text-ink-500">Program</dt><dd className="font-medium">{app.program}</dd></div>
              <div><dt className="text-ink-500">Email</dt><dd className="truncate">{app.email}</dd></div>
              <div><dt className="text-ink-500">Entrance / merit score</dt><dd className="font-medium tabular-nums">{app.entrance_score ?? "Not recorded"}</dd></div>
              <div><dt className="text-ink-500">Offer tuition</dt><dd className="font-medium tabular-nums">{app.tuition_amount ? inr(app.tuition_amount) : "Not set"}</dd></div>
            </dl>
            <Section title="Documents">
              <DocumentList documents={app.documents} busy={run.isPending} onCheck={(d, status, why) => run.mutate(() => campusAdmin.checkDocument(institutionId, id, d.id, status, why))} />
            </Section>
            <PermissionGate permission="admissions.applications.edit">
              <Section title="Score and offer">
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Entrance / merit score">
                    <div className="flex gap-2"><TextInput type="number" min={0} value={score} onChange={(e) => setScore(e.target.value)} />
                      <Button size="sm" variant="outline" disabled={score === "" || closed || run.isPending} onClick={() => run.mutate(() => campusAdmin.setScore(institutionId, id, Number(score)))}>Save</Button></div>
                  </Field>
                  <Field label="Offer tuition">
                    <div className="flex gap-2"><TextInput type="number" min={0} value={fee} onChange={(e) => setFee(e.target.value)} />
                      <Button size="sm" variant="outline" disabled={!(Number(fee) > 0) || closed || run.isPending} onClick={() => run.mutate(() => campusAdmin.setOfferFee(institutionId, id, Number(fee)))}>Save</Button></div>
                  </Field>
                </div>
              </Section>
              <Section title="Move forward">
                <div className="flex flex-wrap gap-2">
                  {app.next_move ? <Button disabled={run.isPending} onClick={() => run.mutate(() => campusAdmin.advance(institutionId, id, app.next_move!.action))}>{app.next_move.label}</Button> : null}
                </div>
                {!closed ? (
                  <div className="flex gap-2 pt-2">
                    <TextInput placeholder="Reason to waitlist or reject" value={reason} onChange={(e) => setReason(e.target.value)} />
                    <Button size="sm" variant="outline" disabled={!reason.trim() || run.isPending} onClick={() => run.mutate(() => campusAdmin.advance(institutionId, id, "waitlist", reason))}>Waitlist</Button>
                    <Button size="sm" variant="outline" disabled={!reason.trim() || run.isPending} onClick={() => run.mutate(() => campusAdmin.advance(institutionId, id, "reject", reason))}>Reject</Button>
                  </div>
                ) : null}
              </Section>
            </PermissionGate>
            {app.history.length ? (
              <Section title="History"><ul className="space-y-1 text-xs text-ink-600">{app.history.map((h, i) => <li key={i}>{h.from ?? "start"} → {h.to}{h.reason ? ` · ${h.reason}` : ""}</li>)}</ul></Section>
            ) : null}
          </div>
        )}
      </DetailDrawer>
      {app ? <EnrollModal institutionId={institutionId} application={app} open={enrolling} onClose={() => setEnrolling(false)} /> : null}
    </>
  );
}
