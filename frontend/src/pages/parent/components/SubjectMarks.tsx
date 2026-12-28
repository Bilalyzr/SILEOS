/** Itemised marks of one term. */
import type { TermResult } from "@/types/parent";

export function SubjectMarks({ result }: { result: TermResult }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full text-left text-sm tabular-nums">
        <thead className="bg-slate-50 text-slate-500">
          <tr>{["Subject", "Marks", "Percentage", "Grade", "Result"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>
          {result.subjects.map((s) => (
            <tr key={s.subject} className="border-t border-slate-100">
              <td className="p-3">{s.subject}</td>
              <td className="p-3">{s.absent ? "Absent" : `${s.marks ?? "—"} / ${s.max_marks}`}</td>
              <td className="p-3">{s.percentage}%</td>
              <td className="p-3">{s.grade || "—"}</td>
              <td className={`p-3 ${s.passed ? "" : "font-semibold text-red-600"}`}>{s.passed ? "Pass" : "Arrear"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
