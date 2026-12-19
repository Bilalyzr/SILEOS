/** Tab 1 — Assigned courses as cards with a syllabus progress bar; a card opens the syllabus drawer. */
import { useState } from "react";
import { BookOpen, Users } from "lucide-react";
import { CampusOsEmpty } from "@/components/institutions/CampusOsPrimitives";
import { formatSyllabusProgress } from "./courses-helpers";
import type { AssignedCourse, SyllabusUnit } from "./courses-types";
import { ProgressBar } from "./Fields";
import { SyllabusDrawer } from "./SyllabusDrawer";

export function CoursesTab({ iid, courses, units }: { iid: number; courses: readonly AssignedCourse[]; units: readonly SyllabusUnit[] }) {
  const [openId, setOpenId] = useState<number | null>(null);
  const open = courses.find((c) => c.course_id === openId) ?? null;
  if (!courses.length) return <CampusOsEmpty icon={BookOpen} title="No assigned courses" description="Courses linked to your batches appear here." />;
  return (
    <div className="space-y-4">
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Assigned courses">
        {courses.map((c) => (
          <li key={c.course_id}>
            <button
              type="button"
              onClick={() => setOpenId(c.course_id)}
              className="w-full space-y-3 rounded-xl border border-ink-900/10 bg-white p-4 text-left transition hover:border-copper-500/60 hover:shadow-lift"
              aria-label={`Open syllabus for ${c.course_code} ${c.course_name}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-xs text-ink-500">{c.course_code}</p>
                  <h3 className="truncate font-semibold text-ink-900">{c.course_name}</h3>
                </div>
                <span className="shrink-0 rounded-pill bg-limestone-100 px-2 py-0.5 text-xs text-ink-700">{c.batch_name}</span>
              </div>
              <p className="flex items-center gap-1 text-sm text-ink-600"><Users size={14} aria-hidden="true" /> <span className="tabular-nums">{c.enrolled_count}</span> enrolled</p>
              <ProgressBar pct={c.syllabus_pct} label={formatSyllabusProgress(c)} />
            </button>
          </li>
        ))}
      </ul>
      <SyllabusDrawer iid={iid} course={open} units={units} onClose={() => setOpenId(null)} />
    </div>
  );
}
