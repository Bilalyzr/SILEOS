/** Client-side aggregates computed only from real marks; nothing is estimated. */
import type { ExamResult, ExamWithResult } from "./exam-types";

/** True when at least one paper has a real mark entered (absent and blank marks do not count). */
export function isGraded(result: ExamResult | null): result is ExamResult {
  return !!result && Object.values(result.marks ?? {}).some((m) => !m.absent && typeof m.marks === "number");
}

export interface TermSummary { term: string; percent: number; exams: number; total: number; max: number }

/** Marks obtained over marks available per term, across every graded exam in that term. */
export function termSummaries(rows: ExamWithResult[]): TermSummary[] {
  const byTerm = new Map<string, { total: number; max: number; exams: number; order: number }>();
  rows.forEach(({ exam, result }, order) => {
    if (!isGraded(result) || !(result.max_total > 0)) return;
    const key = exam.term_name || "Current term";
    const cur = byTerm.get(key) ?? { total: 0, max: 0, exams: 0, order };
    cur.total += result.total;
    cur.max += result.max_total;
    cur.exams += 1;
    byTerm.set(key, cur);
  });
  return [...byTerm.entries()]
    .sort((a, b) => b[1].order - a[1].order)
    .map(([term, v]) => ({ term, percent: Math.round((v.total / v.max) * 1000) / 10, exams: v.exams, total: v.total, max: v.max }));
}

export interface SubjectMastery { subject: string; percent: number; attempts: number }

/** Average percentage per subject over all graded papers. */
export function subjectMastery(rows: ExamWithResult[]): SubjectMastery[] {
  const bySubject = new Map<string, { got: number; max: number; n: number }>();
  for (const { result } of rows) {
    if (!isGraded(result)) continue;
    for (const p of result.papers) {
      const m = result.marks[String(p.id)];
      if (!m || m.absent || typeof m.marks !== "number" || !(p.max_marks > 0)) continue;
      const cur = bySubject.get(p.subject) ?? { got: 0, max: 0, n: 0 };
      cur.got += m.marks;
      cur.max += p.max_marks;
      cur.n += 1;
      bySubject.set(p.subject, cur);
    }
  }
  return [...bySubject.entries()].map(([subject, v]) => ({ subject, percent: Math.round((v.got / v.max) * 1000) / 10, attempts: v.n }));
}
