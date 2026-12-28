/** Published term results, one term at a time, with a printable report card. */
import { useState } from "react";
import { parentService } from "@/api/parent";
import { Button } from "@/components/ui/button";
import type { ParentChild, TermResult } from "@/types/parent";
import { Figure, Loaded, Note, useChildQuery } from "./parts";
import { SubjectMarks } from "./SubjectMarks";
import { ReportCardModal } from "./ReportCardModal";

export function termFigures(r: TermResult) {
  const scored = r.subjects.reduce((sum, s) => sum + (s.marks ?? 0), 0);
  const max = r.subjects.reduce((sum, s) => sum + s.max_marks, 0);
  const credits = r.subjects.every((s) => s.credits != null) && r.subjects.length ? r.subjects.reduce((sum, s) => sum + (s.credits ?? 0), 0) : null;
  return { percent: max ? Math.round((scored / max) * 1000) / 10 : null, credits, arrears: r.subjects.filter((s) => !s.passed).length };
}

export function ReportCardsTab({ child }: { child: ParentChild }) {
  const query = useChildQuery(child, "results", parentService.results);
  const [term, setTerm] = useState("");
  const [printing, setPrinting] = useState(false);
  return (
    <Loaded query={query}>
      {(rows) => {
        const result = rows.find((r) => r.term_label === term) ?? rows[0];
        if (!result) return <Note>No results have been published yet.</Note>;
        const f = termFigures(result);
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="text-sm text-slate-600">Term{" "}
                <select value={result.term_label} onChange={(e) => setTerm(e.target.value)} className="rounded-full border border-slate-200 bg-white px-3 py-2">
                  {rows.map((r) => <option key={r.id}>{r.term_label}</option>)}
                </select>
              </label>
              <Button variant="outline" onClick={() => setPrinting(true)}>Print / Download Report Card</Button>
            </div>
            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Figure label="SGPA" value={result.sgpa} />
              <Figure label="CGPA" value={result.cgpa} />
              <Figure label={f.credits == null ? "Percentage" : "Credits"} value={f.credits ?? (f.percent == null ? "—" : `${f.percent}%`)} />
              <Figure label="Result" value={result.result_status === "ARREAR" ? `Arrear (${f.arrears})` : result.result_status === "PASS" ? "Pass" : "Withheld"} warn={result.result_status !== "PASS"} />
            </dl>
            <SubjectMarks result={result} />
            <ReportCardModal child={child} result={result} open={printing} onClose={() => setPrinting(false)} />
          </div>
        );
      }}
    </Loaded>
  );
}
