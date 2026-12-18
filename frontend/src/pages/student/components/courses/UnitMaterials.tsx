/** Unit-wise study material: each unit (lesson) of a campus course with its attached file. */
import * as React from "react";
import { BookOpen } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, QueryBoundary } from "../academics/student-ui";
import { useLearningCourse, useLearningCourses } from "./courses-shared";
import { DownloadButton } from "./DownloadButton";

export function UnitMaterials({ institutionId }: { institutionId: number }) {
  const courses = useLearningCourses(institutionId);
  const [picked, setPicked] = React.useState<string>("");
  const list = courses.data ?? [];
  const courseId = picked !== "" ? Number(picked) : list[0]?.id ?? null;
  const detail = useLearningCourse(institutionId, courseId);
  return (
    <QueryBoundary query={courses} label="your courses">
      {list.length === 0 ? (
        <EmptyState icon={<BookOpen size={40} />} text="No campus courses are published for you yet." />
      ) : (
        <div className="space-y-3">
          <div className="w-72">
            <Select value={courseId !== null ? String(courseId) : ""} onValueChange={setPicked}>
              <SelectTrigger aria-label="Course"><SelectValue placeholder="Select course" /></SelectTrigger>
              <SelectContent>{list.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.title}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <QueryBoundary query={detail} label="the course units">
            {(detail.data?.content ?? []).length === 0 ? (
              <EmptyState icon={<BookOpen size={40} />} text="This course has no units yet." />
            ) : (
              <ol className="divide-y divide-ink-900/10 overflow-hidden rounded-lg border border-ink-900/10 bg-white">
                {(detail.data?.content ?? []).map((l, i) => (
                  <li key={l.id} className="flex items-center justify-between gap-4 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink-900">Unit {i + 1}: {l.title}</p>
                      {l.body ? <p className="line-clamp-1 text-xs text-ink-500">{l.body}</p> : null}
                    </div>
                    {l.resource_id ? <DownloadButton institutionId={institutionId} resourceId={l.resource_id} filename={l.title} /> : <span className="text-xs text-ink-400">No file attached</span>}
                  </li>
                ))}
              </ol>
            )}
          </QueryBoundary>
        </div>
      )}
    </QueryBoundary>
  );
}
