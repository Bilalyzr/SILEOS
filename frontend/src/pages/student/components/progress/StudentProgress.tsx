/** /student/progress: trajectory and subject mastery built from real exam results, plus mentor data from GET student/progress. */
import { useQuery } from "@tanstack/react-query";
import { Award, BookOpen, TrendingUp, User } from "lucide-react";
import { api } from "@/api/axios";
import { usePermission } from "@/auth/rbac/usePermission";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { useWorkspace, WorkspaceFrame } from "@/pages/campus/workspace-helpers";
import { QueryBoundary } from "../academics/student-ui";
import { isGraded, subjectMastery, termSummaries } from "../exams/exam-calc";
import { useExamList, useExamResults } from "../exams/exam-data";
import { apiError, num } from "../exams/exam-helpers";
import { useStudentMemberId } from "../fees/fees-data";
import { PdfButton } from "../fees/PdfButton";
import { AtRiskBanner, MentorNotes } from "./MentorSection";
import { ProgressCharts } from "./ProgressCharts";
import { normalizeProgress } from "./progress-types";

function Kpi({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between rounded-xl border border-ink-900/10 bg-white p-4">
      <div className="min-w-0">
        <p className="mb-1 text-xs text-ink-500">{label}</p>
        <p className="text-2xl font-bold tabular-nums text-ink-900">{value}</p>
      </div>
      <div className="rounded-lg bg-limestone-100 p-2 text-ink-700">{icon}</div>
    </div>
  );
}

function ProgressBody({ iid }: { iid: number }) {
  const snap = useQuery({ queryKey: ["student-progress", iid], queryFn: async () => normalizeProgress((await api.get<unknown>(`/institutions/${iid}/student/progress`)).data) });
  const exams = useExamList(iid);
  const results = useExamResults(iid, exams.data);
  const memberId = useStudentMemberId(iid);
  const graded = results.rows.filter((r) => isGraded(r.result));
  const terms = termSummaries(results.rows);
  const subjects = subjectMastery(results.rows);
  const totals = graded.reduce((acc, { result }) => ({ got: acc.got + (result?.total ?? 0), max: acc.max + (result?.max_total ?? 0) }), { got: 0, max: 0 });
  const overall = totals.max > 0 ? (totals.got / totals.max) * 100 : null;
  const latest = terms.length > 0 ? terms[terms.length - 1] : null;
  const notPassed = graded.filter((r) => r.result && !r.result.passed).length;
  return (
    <QueryBoundary query={exams} label="your exam results">
      <div className="space-y-6">
        {results.isError && <CampusOsError message={apiError(results.error, "Some exam results could not be loaded.")} retry={() => void results.refetch()} />}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Kpi label="Overall score" value={overall === null ? "-" : `${num(overall, 1)}%`} icon={<Award size={22} />} />
          <Kpi label={latest ? `${latest.term} score` : "Latest term score"} value={latest ? `${num(latest.percent, 1)}%` : "-"} icon={<TrendingUp size={22} />} />
          <Kpi label="Subjects assessed" value={String(subjects.length)} icon={<BookOpen size={22} />} />
          <Kpi label="Mentor notes" value={snap.data ? String(snap.data.mentor_feedback.length) : "-"} icon={<User size={22} />} />
        </div>
        {snap.isError && <CampusOsError message={apiError(snap.error, "Your mentor notes could not be loaded.")} retry={() => void snap.refetch()} />}
        {snap.data && <AtRiskBanner data={snap.data} notPassed={notPassed} />}
        <ProgressCharts terms={terms} subjects={subjects} loading={results.isLoading} />
        {memberId !== null && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-ink-900/10 bg-white p-4">
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold text-ink-900">Parent progress summary</h3>
              <p className="text-sm text-ink-600">A printable report card with your published results, to share with your parents.</p>
            </div>
            <PdfButton path={`/institutions/${iid}/pilot/report-cards/${memberId}.pdf`} filename="report-card.pdf">Download report card</PdfButton>
          </div>
        )}
        {snap.data && <MentorNotes notes={snap.data.mentor_feedback} />}
      </div>
    </QueryBoundary>
  );
}

export function StudentProgress() {
  const { ws, loading } = useWorkspace();
  const { role } = usePermission();
  return (
    <WorkspaceFrame role={role} ws={ws} loading={loading} permission="progress.growth.view" title="My Progress" subtitle="Term-over-term growth, subject mastery and mentor insights.">
      {ws && <ProgressBody iid={ws.institutionId} />}
    </WorkspaceFrame>
  );
}
