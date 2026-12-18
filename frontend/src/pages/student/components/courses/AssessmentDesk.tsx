/** Assessments for the student's batch from GET /academics: due countdown, status, own score and faculty feedback. */
import * as React from "react";
import { ClipboardCheck } from "lucide-react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { useAssessments, useMyBatches } from "../academics/campus-api";
import { combineQueries, EmptyState, fmtDate, QueryBoundary } from "../academics/student-ui";
import { countdown, toView, type AssessmentStatus } from "./assessment-utils";

const BADGE: Record<AssessmentStatus, string> = { graded: "Graded", overdue: "Overdue", due: "Pending", open: "Open" };

export function AssessmentDesk({ institutionId }: { institutionId: number }) {
  const { query: overview, batches } = useMyBatches(institutionId);
  const assessments = useAssessments(institutionId, batches[0]?.id);
  const rows = React.useMemo(() => (assessments.data ?? []).map((a) => toView(a, new Date())), [assessments.data]);
  return (
    <section aria-label="Assessments" className="space-y-3">
      <h3 className="font-semibold text-ink-900">Assessments for my batch</h3>
      <QueryBoundary query={combineQueries(overview, assessments)} label="your assessments">
        {rows.length === 0 ? (
          <EmptyState icon={<ClipboardCheck size={40} />} text="No assessments have been set for your batch yet." />
        ) : (
          <ul className="divide-y divide-ink-900/10 overflow-hidden rounded-lg border border-ink-900/10 bg-white">
            {rows.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink-900">{v.title}</p>
                  <p className="text-xs text-ink-500">{v.dueOn ? `Due ${fmtDate(v.dueOn)} · ` : ""}{v.status === "graded" ? "Scored" : countdown(v)}</p>
                  {v.feedback ? <p className="mt-1 text-sm text-ink-700">Faculty feedback: {v.feedback}</p> : null}
                </div>
                <span className="text-sm font-semibold tabular-nums text-ink-900">{v.score !== null ? `${v.score} / ${v.maxScore}` : `— / ${v.maxScore}`}</span>
                <StatusBadge status={v.status} label={BADGE[v.status]} />
              </li>
            ))}
          </ul>
        )}
      </QueryBoundary>
    </section>
  );
}
