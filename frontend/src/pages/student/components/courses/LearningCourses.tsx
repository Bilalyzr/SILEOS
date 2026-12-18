import * as React from "react";
import { BookOpen } from "lucide-react";
import { completionPct, type LearningCourse } from "./courses-shared";
import { CompletionBar, LearningCourseDrawer } from "./LearningCourseDrawer";

/** Cards for the campus's own courses with the student's live syllabus completion. */
export function LearningCourses({ institutionId, courses }: { institutionId: number; courses: readonly LearningCourse[] }) {
  const [open, setOpen] = React.useState<LearningCourse | null>(null);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {courses.map((c) => (
          <button type="button" key={c.id} onClick={() => setOpen(c)} className="rounded-lg border border-ink-900/10 bg-white p-4 text-left transition-all hover:border-ink-900/20 hover:shadow-sm">
            <h4 className="truncate font-semibold text-ink-900">{c.title}</h4>
            <p className="mt-1 line-clamp-2 min-h-[2rem] text-xs text-ink-500">{c.summary || "No description."}</p>
            <p className="mt-2 flex items-center gap-1 text-sm text-ink-600"><BookOpen size={14} aria-hidden="true" /> {c.lessons} unit{c.lessons === 1 ? "" : "s"} · {completionPct(c)}% done</p>
            <div className="mt-3 border-t border-ink-900/10 pt-3"><CompletionBar course={c} /></div>
          </button>
        ))}
      </div>
      <LearningCourseDrawer institutionId={institutionId} course={open} onClose={() => setOpen(null)} />
    </>
  );
}
