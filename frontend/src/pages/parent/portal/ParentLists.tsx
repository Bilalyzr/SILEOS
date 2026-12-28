import type { ParentDashboardData } from "@/types/parent";

function Panel({ title, empty, rows }: { title: string; empty: string; rows: { key: string; main: string; side: string }[] }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-[#0F172A]">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">{empty}</p>
      ) : (
        <ul className="mt-2 divide-y divide-slate-100">
          {rows.map((row) => (
            <li key={row.key} className="flex items-start justify-between gap-3 py-2 text-sm">
              <span className="text-slate-800">{row.main}</span>
              <span className="shrink-0 text-slate-500">{row.side}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function ParentLists({ data }: { data: ParentDashboardData }) {
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Panel title="Needs your attention" empty="Nothing is waiting for you."
        rows={data.pending_actions.map((a) => ({ key: `${a.type}-${a.ref_id}-${a.title}`, main: a.title, side: a.detail }))} />
      <Panel title="Today" empty="No classes or deadlines today."
        rows={data.today.map((t, i) => ({ key: `${t.type}-${i}`, main: t.title, side: t.time || t.detail }))} />
      <Panel title="Subject attendance" empty="No subject attendance has been recorded."
        rows={data.subject_attendance.map((s) => ({ key: String(s.course_id), main: s.course_name, side: `${s.percentage}%` }))} />
      <Panel title="Term performance" empty="No results have been published."
        rows={data.term_performance.map((t) => ({ key: t.term, main: t.term, side: t.cgpa ? `CGPA ${t.cgpa}` : `${t.percent}%` }))} />
    </div>
  );
}
