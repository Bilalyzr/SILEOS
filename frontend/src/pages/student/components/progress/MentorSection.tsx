/** At-risk banner with the recovery plan, and mentor notes, from GET student/progress. */
import { AlertTriangle } from "lucide-react";
import { CampusOsEmpty } from "@/components/institutions/CampusOsPrimitives";
import { fmtDate, text } from "../exams/exam-helpers";
import type { ProgressData } from "./progress-types";

export function AtRiskBanner({ data, notPassed }: { data: ProgressData; notPassed: number }) {
  if (!data.at_risk_flag && notPassed === 0) return null;
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl border-2 border-rose-200 bg-rose-50 p-4">
      <AlertTriangle size={22} className="mt-0.5 shrink-0 text-rose-600" />
      <div className="text-sm text-rose-700">
        <h3 className="font-semibold text-rose-800">Academic attention required</h3>
        {data.at_risk_flag && <p>Your mentor has flagged you for additional support.</p>}
        {notPassed > 0 && <p>You have not passed {notPassed} published exam{notPassed === 1 ? "" : "s"}.</p>}
        {data.intervention_plan && <p className="mt-1"><b>Recovery plan:</b> {data.intervention_plan}</p>}
      </div>
    </div>
  );
}

export function MentorNotes({ notes }: { notes: ProgressData["mentor_feedback"] }) {
  return (
    <section className="space-y-3">
      <h3 className="font-semibold text-ink-900">Mentor notes</h3>
      {notes.length === 0 ? (
        <CampusOsEmpty title="No mentor notes yet" description="Notes from your mentor will appear here." />
      ) : (
        notes.map((f, i) => (
          <div key={`${f.date ?? ""}-${i}`} className="rounded-lg border border-ink-900/10 bg-white p-4">
            <div className="mb-1 flex items-center justify-between text-sm">
              <span className="font-medium text-ink-900">{text(f.mentor)}</span>
              <span className="text-xs text-ink-500">{fmtDate(f.date)}{f.type ? ` · ${f.type}` : ""}</span>
            </div>
            <p className="text-sm text-ink-700">{f.feedback ?? ""}</p>
          </div>
        ))
      )}
    </section>
  );
}
