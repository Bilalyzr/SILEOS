import * as React from "react";
import { BookOpen, User } from "lucide-react";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { fmtDate } from "../academics/student-ui";
import { safeNum, type EnrolledCourse } from "./courses-shared";

function SyllabusBar({ course }: { course: EnrolledCourse }) {
  const pct = safeNum(course.syllabus_pct);
  const color = pct >= 80 ? "bg-emerald-500" : pct >= 50 ? "bg-amber-500" : "bg-rose-500";
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="text-ink-500">Syllabus progress</span>
        <span className="font-medium text-ink-900">
          {safeNum(course.syllabus_completed_units)} / {safeNum(course.syllabus_total_units)} units ({pct.toFixed(0)}%)
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-ink-100">
        <div className={`h-full ${color}`} style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
    </div>
  );
}

export function RegistrarCourses({ courses }: { courses: readonly EnrolledCourse[] }) {
  const [open, setOpen] = React.useState<EnrolledCourse | null>(null);

  return (
    <>
      {(
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {courses.map((course) => (
            <button
              type="button"
              key={course.id}
              className="rounded-lg border border-ink-900/10 bg-white p-4 text-left transition-all hover:border-ink-900/20 hover:shadow-sm"
              onClick={() => setOpen(course)}
            >
              <div className="mb-3 flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <h4 className="truncate font-semibold text-ink-900">{course.title || "Course"}</h4>
                  <p className="text-xs text-ink-500">{course.course_code || "—"}</p>
                </div>
                <StatusBadge status={course.status} />
              </div>
              <div className="space-y-2 text-sm text-ink-600">
                <div className="flex items-center gap-1"><User size={14} /> {course.faculty_name || "—"}</div>
                <div className="flex items-center gap-1"><BookOpen size={14} /> {safeNum(course.credits)} credits</div>
              </div>
              <div className="mt-3 border-t border-ink-900/10 pt-3">
                <SyllabusBar course={course} />
                <p className="mt-1 text-xs text-ink-400">Enrolled: {fmtDate(course.enrollment_date)}</p>
              </div>
            </button>
          ))}
        </div>
      )}
      <DetailDrawer open={!!open} title={open?.title || "Course details"} onClose={() => setOpen(null)}>
        {open && (
          <div className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-3"><p className="text-xs text-ink-500">Course code</p><p className="font-bold text-ink-900">{open.course_code || "—"}</p></div>
              <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-3"><p className="text-xs text-ink-500">Credits</p><p className="font-bold text-ink-900">{safeNum(open.credits)}</p></div>
              <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-3"><p className="text-xs text-ink-500">Faculty</p><p className="font-bold text-ink-900">{open.faculty_name || "—"}</p></div>
            </div>
            <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-3"><SyllabusBar course={open} /></div>
          </div>
        )}
      </DetailDrawer>
    </>
  );
}
