import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusAcademics } from "@/api/campus-admin-academics";
import type { Course } from "@/types/campus-academics";
import { Section } from "../shared/kit";
import { CourseModal } from "./CourseModal";
import { SyllabusTable } from "./SyllabusTable";

export function CatalogTab({ institutionId }: { institutionId: number }) {
  const [editing, setEditing] = React.useState<Course | "new" | null>(null);
  const courses = useQuery({ queryKey: ["desk-courses", institutionId], queryFn: () => campusAcademics.courses(institutionId) });
  const departments = useQuery({ queryKey: ["desk-departments", institutionId], queryFn: () => campusAcademics.departments(institutionId) });
  const dept = (id: number | null) => departments.data?.find((d) => d.id === id)?.name ?? "—";
  const columns: DataTableColumn<Course>[] = [
    { key: "code", header: "Code", render: (c) => <span className="font-mono">{c.code || "—"}</span> }, { key: "title", header: "Title" },
    { key: "credits", header: "Credits", render: (c) => <span className="tabular-nums">{c.credits}</span> },
    { key: "department", header: "Department", searchValue: (c) => dept(c.department_id), render: (c) => dept(c.department_id) },
    { key: "total_units", header: "Total units", render: (c) => <span className="tabular-nums">{c.total_units}</span> },
  ];
  if (courses.isError) return <CampusOsError message="The course catalog could not be loaded." retry={() => void courses.refetch()} />;
  return (
    <div className="space-y-8">
      <Section title="Course catalog" action={<PermissionGate permission="courses.courses.edit"><Button size="sm" onClick={() => setEditing("new")}>Add course</Button></PermissionGate>}>
        <DataTable<Course> columns={columns} rows={courses.data ?? []} loading={courses.isLoading} rowKey={(c) => c.id} onRowClick={setEditing} searchKeys={["code", "title"]} searchPlaceholder="Search courses…" emptyTitle="No courses yet" emptyDescription="Add the first course." />
      </Section>
      <Section title="Syllabus completion"><SyllabusTable institutionId={institutionId} /></Section>
      <CourseModal institutionId={institutionId} course={editing === "new" ? null : editing} open={editing !== null} onClose={() => setEditing(null)} />
    </div>
  );
}
