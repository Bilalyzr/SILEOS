/** Submission Grading Drawer: filterable student list on the left, the grading panel on the right. */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { CampusOsError, CampusOsLoading, errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { fetchSubmissions, keys } from "./courses-api";
import { filterSubmissions, formatDateTime, formatGradedProgress, formatSubmissionProgress, nextUngraded } from "./courses-helpers";
import { SUBMISSION_STATUS_LABELS, type SubmissionStatus, type TeacherAssignment } from "./courses-types";
import { GradingPanel } from "./GradingPanel";

type Filter = SubmissionStatus | "all";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" }, { key: "SUBMITTED", label: "Submitted" }, { key: "LATE", label: "Late" },
  { key: "NOT_SUBMITTED", label: "Not Submitted" }, { key: "GRADED", label: "Graded" },
];

export function SubmissionsDrawer({ iid, assignment, onClose }: { iid: number; assignment: TeacherAssignment | null; onClose: () => void }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [pick, setPick] = useState<number | null>(null);
  const q = useQuery({ queryKey: keys.submissions(iid, assignment?.id ?? 0), queryFn: () => fetchSubmissions(iid, assignment!.id), enabled: assignment !== null });
  const all = q.data?.submissions ?? [];
  const live = q.data?.assignment ?? assignment;
  const shown = filterSubmissions(all, filter);
  const current = all.find((s) => s.student_id === pick) ?? null;
  const next = nextUngraded(all, pick);
  const close = () => { setPick(null); setFilter("all"); onClose(); };

  return (
    <DetailDrawer wide open={assignment !== null} onClose={close} title={assignment ? `${assignment.title} · ${assignment.course_name}` : "Submissions"}>
      {live ? (
        <div className="space-y-4">
          <p className="text-sm tabular-nums text-ink-700">{formatSubmissionProgress(live)} · {formatGradedProgress(live)} · Max {live.max_marks} · Due {formatDateTime(live.due_at)}</p>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Submission filter">
            {FILTERS.map((f) => (
              <button key={f.key} type="button" role="tab" aria-selected={filter === f.key} onClick={() => setFilter(f.key)}
                className={`rounded-pill px-3 py-1 text-xs font-medium ${filter === f.key ? "bg-ink-900 text-white" : "border border-ink-900/15 bg-white text-ink-800"}`}>
                {f.label} <span className="tabular-nums">({filterSubmissions(all, f.key).length})</span>
              </button>
            ))}
          </div>
          {q.isLoading ? <CampusOsLoading label="Loading submissions" /> : q.isError ? (
            <CampusOsError message={errorMessage(q.error, "Submissions could not be loaded.")} retry={() => void q.refetch()} />
          ) : (
            <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
              <ul className="max-h-[60vh] space-y-1 overflow-y-auto" aria-label="Students">
                {shown.length === 0 ? <li className="p-3 text-sm text-ink-500">No students match this filter.</li> : shown.map((s) => (
                  <li key={s.student_id}>
                    <button type="button" aria-pressed={pick === s.student_id} onClick={() => setPick(s.student_id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm ${pick === s.student_id ? "border-copper-500 bg-copper-500/10" : "border-ink-900/10 bg-white"}`}>
                      <span className="truncate font-medium text-ink-900">{s.student_name}</span>
                      <span className="shrink-0 text-xs tabular-nums text-ink-600">{s.status === "GRADED" ? `${s.marks_obtained}/${live.max_marks}` : SUBMISSION_STATUS_LABELS[s.status]}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {current ? (
                <GradingPanel key={current.student_id} iid={iid} assignment={live} submission={current} hasNext={next !== null} onNext={() => next && setPick(next.student_id)} />
              ) : (
                <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-ink-900/20 p-6 text-sm text-ink-600">
                  Pick a student to grade.
                  <button type="button" className="text-copper-550 underline disabled:opacity-50 disabled:no-underline" disabled={next === null} onClick={() => next && setPick(next.student_id)}>Start with next ungraded →</button>
                </div>
              )}
            </div>
          )}
        </div>
      ) : null}
    </DetailDrawer>
  );
}
