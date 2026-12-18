/** Published results per exam from GET exams/{id}/results/me, with printable marksheets and term totals. */
import { CampusOsEmpty, CampusOsError, CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PdfButton } from "../fees/PdfButton";
import { useExamList, useExamResults } from "./exam-data";
import { apiError, num, text } from "./exam-helpers";
import { isGraded, termSummaries } from "./exam-calc";
import { QueryBoundary } from "../academics/student-ui";
import type { ExamResult } from "./exam-types";

function ResultCard({ iid, examId, name, term, r }: { iid: number; examId: number; name: string; term: string | null; r: ExamResult }) {
  return (
    <section className="rounded-xl border border-ink-900/10 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold text-ink-900">{name}</h3>
          <p className="text-xs text-ink-500">{term ?? "Term"} · Roll {text(r.roll_number)} · {text(r.batch_name)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm text-ink-700">
          <span>Total <b className="tabular-nums">{num(r.total, 0)}/{num(r.max_total, 0)}</b></span>
          <span>Percent <b className="tabular-nums">{r.percent === null ? "-" : `${num(r.percent, 1)}%`}</b></span>
          <span>Rank <b className="tabular-nums">{r.rank ?? "-"}</b> of {r.students}</span>
          <StatusBadge status={r.passed ? "approved" : "rejected"} label={r.passed ? "Pass" : "Not passed"} />
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-ink-500"><th className="py-1 pr-3">Subject</th><th className="pr-3 text-right">Marks</th><th className="pr-3 text-right">Max</th><th className="pr-3 text-right">Pass</th><th>Remarks</th></tr></thead>
          <tbody>
            {r.papers.map((p) => {
              const m = r.marks[String(p.id)];
              const shown = !m ? "-" : m.absent ? "Absent" : m.marks === null ? "Pending" : num(m.marks, 0);
              return (
                <tr key={p.id} className="border-t border-ink-900/5">
                  <td className="py-1.5 pr-3">{text(p.subject)}</td>
                  <td className="pr-3 text-right tabular-nums">{shown}</td>
                  <td className="pr-3 text-right tabular-nums">{num(p.max_marks, 0)}</td>
                  <td className="pr-3 text-right tabular-nums">{num(p.pass_marks, 0)}</td>
                  <td className="text-ink-600">{m?.remarks || ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-3"><PdfButton path={`/institutions/${iid}/exams/${examId}/results/${r.member_id}/marksheet.pdf`} filename={`marksheet-${examId}.pdf`}>Printable marksheet</PdfButton></div>
    </section>
  );
}

export function ResultsTab({ iid }: { iid: number }) {
  const exams = useExamList(iid);
  const results = useExamResults(iid, exams.data);
  const shown = results.rows.filter((x) => isGraded(x.result));
  const terms = termSummaries(results.rows);
  return (
    <QueryBoundary query={exams} label="your results">
      {results.isLoading ? <CampusOsLoading label="Loading results" /> : null}
      {results.isError ? <CampusOsError message={apiError(results.error, "Some results could not be loaded.")} retry={() => void results.refetch()} /> : null}
      {!results.isLoading && shown.length === 0 && !results.isError ? (
        <CampusOsEmpty title="No results published" description="Marks appear here once your exam office publishes them." />
      ) : null}
      <div className="space-y-4">
        {terms.length > 0 && (
          <div className="flex flex-wrap gap-3">
            {terms.map((t) => (
              <div key={t.term} className="rounded-lg border border-ink-900/10 bg-white p-3 text-sm">
                <p className="text-xs text-ink-500">{t.term} overall</p>
                <p className="text-lg font-bold tabular-nums text-ink-900">{num(t.percent, 1)}%</p>
                <p className="text-xs text-ink-500">{num(t.total, 0)} of {num(t.max, 0)} marks · {t.exams} exam(s)</p>
              </div>
            ))}
            <p className="basis-full text-xs text-ink-500">SGPA and CGPA are not shown: the campus grading policy defines letter grades, not grade points.</p>
          </div>
        )}
        {shown.map(({ exam, result }) => result && <ResultCard key={exam.id} iid={iid} examId={exam.id} name={exam.name} term={exam.term_name} r={result} />)}
      </div>
    </QueryBoundary>
  );
}
