import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, Download, ExternalLink, File, FileText, Layers, Video } from "lucide-react";
import { api } from "@/api/axios";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, fmtDate, QueryBoundary, studentRoot } from "../academics/student-ui";
import { useEnrolledCourses } from "./courses-shared";

interface CourseMaterial {
  id: number;
  course_id: number;
  unit_no: number;
  unit_title: string | null;
  title: string;
  material_type: string;
  file_url: string;
  uploaded_at: string | null;
}

const TYPES = [["all", "All types"], ["PDF", "PDF"], ["SLIDES", "Slides"], ["VIDEO", "Video"], ["LINK", "Link"]] as const;

function MaterialIcon({ type }: { type: string }) {
  if (type === "PDF") return <FileText size={16} className="text-red-600" />;
  if (type === "SLIDES") return <FileText size={16} className="text-orange-600" />;
  if (type === "VIDEO") return <Video size={16} className="text-purple-600" />;
  if (type === "LINK") return <Layers size={16} className="text-blue-600" />;
  return <File size={16} className="text-ink-500" />;
}

export function RegistrarMaterials({ institutionId }: { institutionId: number }) {
  const [courseId, setCourseId] = React.useState("");
  const [type, setType] = React.useState("all");
  const courses = useEnrolledCourses(institutionId);
  const materials = useQuery({
    queryKey: ["student-materials", institutionId, courseId],
    enabled: courseId !== "",
    queryFn: () => api.get<CourseMaterial[]>(`${studentRoot(institutionId)}/courses/${courseId}/materials`).then((r) => r.data),
  });

  const groups = React.useMemo(() => {
    const byUnit = new Map<number, CourseMaterial[]>();
    for (const m of Array.isArray(materials.data) ? materials.data : []) {
      if (type !== "all" && m.material_type !== type) continue;
      byUnit.set(m.unit_no, [...(byUnit.get(m.unit_no) ?? []), m]);
    }
    return Array.from(byUnit.entries()).sort(([a], [b]) => a - b);
  }, [materials.data, type]);

  const list = Array.isArray(courses.data) ? courses.data : [];

  return (
    <QueryBoundary query={courses} label="your courses">
      {list.length === 0 ? (
        <EmptyState icon={<BookOpen size={32} />} text="No registrar course materials are published for you." />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="w-64">
              <Select value={courseId} onValueChange={setCourseId}>
                <SelectTrigger><SelectValue placeholder="Select course" /></SelectTrigger>
                <SelectContent>
                  {list.map((c) => (
                    <SelectItem key={c.id} value={String(c.course_id)}>{c.course_code || "Course"} - {c.title || "Untitled"}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="w-48">
              <Select value={type} onValueChange={setType}>
                <SelectTrigger><SelectValue placeholder="All types" /></SelectTrigger>
                <SelectContent>
                  {TYPES.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          {courseId === "" ? (
            <EmptyState icon={<BookOpen size={48} />} text="Select a course to view its materials." />
          ) : (
            <QueryBoundary query={materials} label="materials">
              {groups.length === 0 ? (
                <EmptyState icon={<FileText size={48} />} text="No materials found for this course." />
              ) : (
                <div className="space-y-4">
                  {groups.map(([unitNo, items]) => (
                    <div key={unitNo} className="overflow-hidden rounded-lg border border-ink-900/10 bg-white">
                      <div className="border-b border-ink-900/10 bg-limestone-50 px-4 py-3 font-medium text-ink-900">
                        Unit {unitNo}: {items[0]?.unit_title || "—"}
                      </div>
                      <div className="divide-y divide-ink-900/10">
                        {items.map((m) => (
                          <div key={m.id} className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-ink-900/5">
                            <div className="flex min-w-0 flex-1 items-center gap-3">
                              <div className="rounded-lg bg-ink-100 p-2"><MaterialIcon type={m.material_type} /></div>
                              <div className="min-w-0">
                                <p className="truncate font-medium text-ink-900">{m.title}</p>
                                <p className="text-xs text-ink-500">{m.material_type} · Uploaded {fmtDate(m.uploaded_at)}</p>
                              </div>
                            </div>
                            <a
                              href={m.file_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-ink-900/15 bg-limestone-50 px-3 py-1.5 text-sm text-ink-700 hover:bg-ink-900/5"
                            >
                              {m.material_type === "LINK" ? <><ExternalLink size={14} /> Open</> : <><Download size={14} /> Download</>}
                            </a>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </QueryBoundary>
          )}
        </div>
      )}
    </QueryBoundary>
  );
}
