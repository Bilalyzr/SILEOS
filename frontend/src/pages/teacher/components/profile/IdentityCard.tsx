/** Header identity card and workload summary. */
import { initials } from "@/components/institutions/CampusOsPrimitives";
import type { TeacherProfileData } from "./profile-types";

const dash = (v: string | null) => v || "—";

export function IdentityCard({ p }: { p: TeacherProfileData }) {
  const w = p.workload;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="flex items-start gap-4 rounded-xl border border-ink-900/10 bg-white p-5" aria-label="Identity">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-copper-500 text-lg font-semibold text-white" aria-hidden="true">{initials(p.name)}</div>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-ink-900">{p.name}</h2>
          <p className="text-sm text-ink-600">{dash(p.designation)} · {dash(p.department)}</p>
          <p className="text-sm text-ink-600">Employee ID <span className="tabular-nums">{dash(p.employee_id)}</span></p>
          <p className="truncate text-sm text-ink-600">{p.email}</p>
        </div>
      </section>
      <section className="rounded-xl border border-ink-900/10 bg-white p-5" aria-label="Workload">
        <h2 className="text-base font-semibold text-ink-900">Workload</h2>
        <dl className="mt-2 grid grid-cols-4 gap-2 text-center">
          {[["Courses", w.course_count], ["Batches", w.batch_count], ["Hours / week", w.weekly_hours], ["Classes this week", w.weekly_classes]].map(([label, value]) => (
            <div key={label}><dd className="text-xl font-semibold tabular-nums text-ink-900">{value}</dd><dt className="text-xs text-ink-500">{label}</dt></div>
          ))}
        </dl>
        {w.courses.length ? (
          <ul className="mt-3 space-y-0.5 text-sm text-ink-800">{w.courses.map((c) => <li key={c.id}>{c.title} <span className="text-ink-500">· {c.batch_name}</span></li>)}</ul>
        ) : <p className="mt-3 text-sm text-ink-600">No courses assigned yet.</p>}
      </section>
    </div>
  );
}
