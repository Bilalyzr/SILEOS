/** Course drawer: lessons (the syllabus units) with live completion and the attached resource per unit. */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Circle } from "lucide-react";
import { api } from "@/api/axios";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { Button } from "@/components/ui/button";
import { QueryBoundary } from "../academics/student-ui";
import { completionPct, useLearningCourse, type LearningCourse } from "./courses-shared";
import { DownloadButton } from "./DownloadButton";

export function CompletionBar({ course }: { course: Pick<LearningCourse, "lessons" | "completed"> }) {
  const pct = completionPct(course);
  const color = pct >= 80 ? "bg-emerald-500" : pct >= 50 ? "bg-amber-500" : "bg-rose-500";
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="text-ink-500">Syllabus completion</span>
        <span className="font-medium text-ink-900">{course.completed} / {course.lessons} units ({pct}%)</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-ink-100"><div className={`h-full ${color}`} style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

export function LearningCourseDrawer({ institutionId, course, onClose }: { institutionId: number; course: LearningCourse | null; onClose: () => void }) {
  const client = useQueryClient();
  const query = useLearningCourse(institutionId, course?.id ?? null);
  const complete = useMutation({
    mutationFn: (lessonId: number) => api.put(`/institutions/${institutionId}/learning-courses/${course?.id}/lessons/${lessonId}/complete`),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["student-learning-course", institutionId, course?.id] });
      void client.invalidateQueries({ queryKey: ["student-learning-courses", institutionId] });
    },
  });
  const detail = query.data;
  return (
    <DetailDrawer open={!!course} title={course?.title || "Course"} onClose={onClose}>
      {course && (
        <QueryBoundary query={query} label="the course">
          {detail && (
            <div className="space-y-4">
              {detail.summary ? <p className="text-sm text-ink-700">{detail.summary}</p> : null}
              <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-3"><CompletionBar course={detail} /></div>
              {complete.isError ? <p role="alert" className="text-sm text-rose-600">{errorMessage(complete.error, "Could not record progress.")}</p> : null}
              {detail.content.length === 0 ? (
                <p className="text-sm text-ink-500">No units have been added to this course yet.</p>
              ) : (
                <ol className="divide-y divide-ink-900/10 rounded-lg border border-ink-900/10 bg-white">
                  {detail.content.map((l, i) => (
                    <li key={l.id} className="flex flex-wrap items-center gap-3 p-3">
                      {l.completed ? <CheckCircle2 size={18} className="text-emerald-600" aria-label="Completed" /> : <Circle size={18} className="text-ink-300" aria-label="Not completed" />}
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-ink-900">Unit {i + 1}: {l.title}</p>
                        {l.body ? <p className="line-clamp-2 text-xs text-ink-500">{l.body}</p> : null}
                      </div>
                      {l.resource_id ? <DownloadButton institutionId={institutionId} resourceId={l.resource_id} filename={l.title} label="Material" /> : null}
                      {!l.completed && <Button type="button" size="sm" variant="outline" disabled={complete.isPending} onClick={() => complete.mutate(l.id)}>Mark complete</Button>}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </QueryBoundary>
      )}
    </DetailDrawer>
  );
}
