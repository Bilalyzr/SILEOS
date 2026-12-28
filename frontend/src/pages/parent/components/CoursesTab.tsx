/** Syllabus completion per enrolled course, then the child's assignments. */
import { parentService } from "@/api/parent";
import type { ParentChild } from "@/types/parent";
import { Loaded, Note, useChildQuery } from "./parts";
import { AssignmentsTable } from "./AssignmentsTable";

export function CoursesTab({ child }: { child: ParentChild }) {
  const courses = useChildQuery(child, "courses", parentService.courses);
  const assignments = useChildQuery(child, "assignments", parentService.assignments);
  return (
    <div className="space-y-6">
      <Loaded query={courses}>
        {(rows) =>
          rows.length === 0 ? (
            <Note>No courses are enrolled yet.</Note>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {rows.map((c) => (
                <li key={c.id} className="rounded-xl border border-slate-200 bg-white p-4">
                  <p className="font-semibold text-[#0F172A]">{c.title}</p>
                  <p className="text-xs text-slate-500">{[c.course_code, c.faculty_name].filter(Boolean).join(" · ")}</p>
                  <div role="progressbar" aria-label={`${c.title} syllabus`} aria-valuenow={c.syllabus_pct} aria-valuemin={0} aria-valuemax={100}
                    className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full bg-[#EA580C]" style={{ width: `${Math.min(100, c.syllabus_pct)}%` }} />
                  </div>
                  <p className="mt-1 text-xs tabular-nums text-slate-500">
                    {c.syllabus_completed_units} of {c.syllabus_total_units} units · {Math.round(c.syllabus_pct)}%
                  </p>
                </li>
              ))}
            </ul>
          )
        }
      </Loaded>
      <Loaded query={assignments}>{(rows) => <AssignmentsTable rows={rows} />}</Loaded>
    </div>
  );
}
