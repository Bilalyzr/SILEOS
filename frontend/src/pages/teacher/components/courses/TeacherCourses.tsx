/** /teacher/courses — 3-tab teacher workspace: courses & syllabus, study materials, assignments & grading. */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CampusOsError, CampusOsLoading, errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { useWorkspace } from "@/pages/campus/workspace-helpers";
import { AssignmentsTab } from "./AssignmentsTab";
import { CoursesTab } from "./CoursesTab";
import { fetchAssignments, fetchCourses, fetchMaterials, fetchUnits, keys } from "./courses-api";
import { MaterialsTab } from "./MaterialsTab";

const TABS = [
  { key: "courses", label: "Courses & Syllabus" },
  { key: "materials", label: "Study Materials" },
  { key: "assignments", label: "Assignments & Grading" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

export function TeacherCourses() {
  const { ws, loading } = useWorkspace();
  const iid = ws?.institutionId ?? 0;
  const [tab, setTab] = useState<TabKey>("courses");
  const on = iid > 0;
  const courses = useQuery({ queryKey: keys.courses(iid), queryFn: () => fetchCourses(iid), enabled: on });
  const units = useQuery({ queryKey: keys.units(iid), queryFn: () => fetchUnits(iid), enabled: on });
  const materials = useQuery({ queryKey: keys.materials(iid), queryFn: () => fetchMaterials(iid), enabled: on });
  const assignments = useQuery({ queryKey: keys.assignments(iid), queryFn: () => fetchAssignments(iid), enabled: on });

  if (loading || !on || courses.isLoading) return <CampusOsLoading label="Loading your courses" />;
  if (courses.isError) return <CampusOsError message={errorMessage(courses.error, "Your courses could not be loaded.")} retry={() => void courses.refetch()} />;
  const list = courses.data ?? [];
  const current = tab === "courses" ? units : tab === "materials" ? materials : assignments;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Course workspace">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={`rounded-pill px-4 py-1.5 text-sm font-medium transition ${tab === t.key ? "bg-ink-900 text-white" : "border border-ink-900/15 bg-limestone-50 text-ink-800 hover:bg-limestone-100"}`}>
            {t.label}
          </button>
        ))}
      </div>
      {current.isError ? <CampusOsError message={errorMessage(current.error, "This tab could not be loaded.")} retry={() => void current.refetch()} /> : null}
      {tab === "courses" && !units.isError ? <CoursesTab iid={iid} courses={list} units={units.data ?? []} /> : null}
      {tab === "materials" && !materials.isError ? <MaterialsTab iid={iid} courses={list} units={units.data ?? []} materials={materials.data ?? []} /> : null}
      {tab === "assignments" && !assignments.isError ? <AssignmentsTab iid={iid} courses={list} assignments={assignments.data ?? []} /> : null}
    </div>
  );
}
