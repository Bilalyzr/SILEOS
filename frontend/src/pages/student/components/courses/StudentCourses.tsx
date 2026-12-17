/**
 * Student Courses — /student/courses
 * 3 tabs: Enrolled Courses, Study Materials, Assignments & Submissions
 */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import * as SelectPrimitive from "@radix-ui/react-select";
import { WorkspaceFrame } from "@/pages/campus/workspace-helpers";
import { useWorkspace } from "@/pages/campus/workspace-helpers";
import { usePermission } from "@/auth/rbac/usePermission";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FileText, Upload, ChevronDown, ChevronUp, AlertCircle, CheckCircle, Clock, CalendarDays, BookOpen, DoorOpen, User, Download, File, Video, Layers } from "lucide-react";
import { api } from "@/api/axios";
import { format, parseISO, isPast, addDays } from "date-fns";

const ROOT = (iid: number) => `/institutions/${iid}/student`;

interface EnrolledCourse {
  id: number;
  course_id: number;
  course_code: string;
  title: string;
  credits: number;
  faculty_name: string;
  syllabus_total_units: number;
  syllabus_completed_units: number;
  syllabus_pct: number;
  enrollment_date: string;
  status: string;
}

interface CourseMaterial {
  id: number;
  course_id: number;
  unit_no: number;
  unit_title: string;
  title: string;
  material_type: "PDF" | "SLIDES" | "VIDEO" | "LINK";
  file_url: string;
  uploaded_at: string;
  uploaded_by: number;
}

interface Assignment {
  id: number;
  course_id: number;
  title: string;
  instructions?: string;
  due_at: string;
  max_marks: number;
  allow_late: boolean;
  created_at: string;
  submission?: {
    status: "ASSIGNED" | "SUBMITTED" | "LATE_SUBMITTED" | "GRADED";
    submitted_at?: string;
    file_url?: string;
    student_note?: string;
    marks_obtained?: number;
    faculty_feedback?: string;
  };
}

function StatusBadgeWrapper({ status }: { status: string }) {
  const display = status === "ON_DUTY_EVENT" ? "ON_DUTY" : status;
  return <StatusBadge status={display} />;
}

function MaterialTypeIcon({ type }: { type: string }) {
  switch (type) {
    case "PDF": return <FileText size={16} className="text-red-600" />;
    case "SLIDES": return <FileText size={16} className="text-orange-600" />;
    case "VIDEO": return <Video size={16} className="text-purple-600" />;
    case "LINK": return <Layers size={16} className="text-blue-600" />;
    default: return <File size={16} className="text-ink-500" />;
  }
}

function EnrolledCourses({ institutionId }: { institutionId: number }) {
  const { data: courses } = useQuery({
    queryKey: ["student-courses", institutionId],
    queryFn: () => api.get<EnrolledCourse[]>(`${ROOT(institutionId)}/courses`).then((r) => r.data),
    enabled: !!institutionId,
  });
  const [openDrawer, setOpenDrawer] = React.useState<EnrolledCourse | null>(null);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {courses?.map((course) => (
          <div
            key={course.id}
            className="rounded-lg border border-ink-900/10 bg-white p-4 hover:border-ink-900/20 hover:shadow-sm transition-all cursor-pointer"
            onClick={() => setOpenDrawer(course)}
          >
            <div className="flex items-start justify-between gap-2 mb-3">
              <div className="flex-1 min-w-0">
                <h4 className="font-semibold text-ink-900 truncate">{course.title}</h4>
                <p className="text-xs text-ink-500">{course.course_code}</p>
              </div>
              <StatusBadgeWrapper status={course.status} />
            </div>
            <div className="space-y-2 text-sm text-ink-600">
              <div className="flex items-center gap-1"><User size={14} /> {course.faculty_name || "—"}</div>
              <div className="flex items-center gap-1"><BookOpen size={14} /> {course.credits} Credits</div>
            </div>
            <div className="mt-3 pt-3 border-t border-ink-900/10">
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-ink-500">Syllabus Progress</span>
                <span className="font-medium text-ink-900">{course.syllabus_completed_units} / {course.syllabus_total_units} Units ({course.syllabus_pct.toFixed(0)}%)</span>
              </div>
              <div className="h-2 rounded-full bg-ink-100 overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    course.syllabus_pct >= 80 ? "bg-emerald-500" :
                    course.syllabus_pct >= 50 ? "bg-amber-500" : "bg-rose-500"
                  }`}
                  style={{ width: `${Math.min(course.syllabus_pct, 100)}%` }}
                />
              </div>
              <p className="text-xs text-ink-400 mt-1">Enrolled: {format(parseISO(course.enrollment_date), "PP")}</p>
            </div>
          </div>
        ))}
      </div>
      {(!courses || courses.length === 0) && (
        <div className="text-center py-12 text-ink-500">
          <BookOpen size={48} className="mx-auto mb-3 text-ink-300" />
          <p>No enrolled courses found</p>
        </div>
      )}

      <DetailDrawer
        open={!!openDrawer}
        title={openDrawer?.title || "Course Details"}
        onClose={() => setOpenDrawer(null)}
      >
        {openDrawer && (
          <div className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-3">
                <p className="text-xs text-ink-500">Course Code</p>
                <p className="font-bold text-ink-900">{openDrawer.course_code}</p>
              </div>
              <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-3">
                <p className="text-xs text-ink-500">Credits</p>
                <p className="font-bold text-ink-900">{openDrawer.credits}</p>
              </div>
              <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-3">
                <p className="text-xs text-ink-500">Faculty</p>
                <p className="font-bold text-ink-900">{openDrawer.faculty_name || "—"}</p>
              </div>
            </div>
            <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-3">
              <p className="text-xs text-ink-500 mb-2">Syllabus Progress</p>
              <div className="flex items-center justify-between text-sm mb-1">
                <span className="text-ink-500">Completed</span>
                <span className="font-medium text-ink-900">{openDrawer.syllabus_completed_units} / {openDrawer.syllabus_total_units} Units ({openDrawer.syllabus_pct.toFixed(0)}%)</span>
              </div>
              <div className="h-2 rounded-full bg-ink-100 overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    openDrawer.syllabus_pct >= 80 ? "bg-emerald-500" :
                    openDrawer.syllabus_pct >= 50 ? "bg-amber-500" : "bg-rose-500"
                  }`}
                  style={{ width: `${Math.min(openDrawer.syllabus_pct, 100)}%` }}
                />
              </div>
            </div>
            <div className="pt-2 border-t border-ink-900/10">
              <p className="font-medium text-ink-900 mb-2">Quick Actions</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => setOpenDrawer(null)}>
                  <BookOpen size={14} className="mr-1" /> View Materials
                </Button>
                <Button variant="outline" size="sm" onClick={() => setOpenDrawer(null)}>
                  <FileText size={14} className="mr-1" /> View Assignments
                </Button>
              </div>
            </div>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}

function StudyMaterials({ institutionId }: { institutionId: number }) {
  const [courseFilter, setCourseFilter] = React.useState<number | "all">("all");
  const [typeFilter, setTypeFilter] = React.useState<string>("all");

  const { data: courses } = useQuery({
    queryKey: ["student-courses", institutionId],
    queryFn: () => api.get<EnrolledCourse[]>(`${ROOT(institutionId)}/courses`).then((r) => r.data),
    enabled: !!institutionId,
  });

  const { data: materials } = useQuery({
    queryKey: ["student-materials", institutionId, courseFilter],
    queryFn: () => {
      const courseId = courseFilter === "all" ? undefined : courseFilter;
      return api.get<CourseMaterial[]>(`${ROOT(institutionId)}/courses/${courseId}/materials`).then((r) => r.data);
    },
    enabled: !!institutionId && courseFilter !== "all",
  });

  const filteredMaterials = React.useMemo(() => {
    if (!materials) return [];
    return materials.filter((m) => typeFilter === "all" || m.material_type === typeFilter);
  }, [materials, typeFilter]);

  const groupedByUnit = React.useMemo(() => {
    const groups: Record<number, CourseMaterial[]> = {};
    filteredMaterials.forEach((m) => {
      if (!groups[m.unit_no]) groups[m.unit_no] = [];
      groups[m.unit_no].push(m);
    });
    return groups;
  }, [filteredMaterials]);

  if (courseFilter === "all") {
    return (
      <div className="text-center py-12 text-ink-500">
        <BookOpen size={48} className="mx-auto mb-3 text-ink-300" />
        <p className="text-lg font-medium">Select a course to view materials</p>
        <p className="text-sm">Choose from your enrolled courses above</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <SelectPrimitive.Root value={courseFilter} onValueChange={(v: string) => setCourseFilter(Number(v))} className="w-64">
          <SelectPrimitive.Trigger className="flex h-10 w-full items-center justify-between rounded-lg border border-ink-900/15 bg-white px-3 py-2 text-sm text-ink-900 placeholder:text-ink-400 focus:border-ink-900/30 focus:outline-none focus:ring-1 focus:ring-ink-900/10">
            <SelectPrimitive.Value placeholder="Select course" />
            <SelectPrimitive.Icon><ChevronDown size={16} /></SelectPrimitive.Icon>
          </SelectPrimitive.Trigger>
          <SelectPrimitive.Portal>
            <SelectPrimitive.Content className="relative z-50 min-w-[8rem] max-h-96 rounded-lg border border-ink-900/15 bg-white p-1 shadow-lg focus:outline-none">
              <SelectPrimitive.Viewport className="p-1">
                {courses?.map((c) => (
                  <SelectPrimitive.Item key={c.id} value={String(c.id)} className="relative flex cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none focus:bg-ink-900/5 focus:text-ink-900">
                    <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
                      <SelectPrimitive.ItemIndicator><CheckCircle size={12} /></SelectPrimitive.ItemIndicator>
                    </span>
                    <SelectPrimitive.ItemText>{c.course_code} - {c.title}</SelectPrimitive.ItemText>
                  </SelectPrimitive.Item>
                ))}
              </SelectPrimitive.Viewport>
            </SelectPrimitive.Content>
          </SelectPrimitive.Portal>
        </SelectPrimitive.Root>
        <SelectPrimitive.Root value={typeFilter} onValueChange={(v: string) => setTypeFilter(v)} className="w-48">
          <SelectPrimitive.Trigger className="flex h-10 w-full items-center justify-between rounded-lg border border-ink-900/15 bg-white px-3 py-2 text-sm text-ink-900 placeholder:text-ink-400 focus:border-ink-900/30 focus:outline-none focus:ring-1 focus:ring-ink-900/10">
            <SelectPrimitive.Value placeholder="All types" />
            <SelectPrimitive.Icon><ChevronDown size={16} /></SelectPrimitive.Icon>
          </SelectPrimitive.Trigger>
          <SelectPrimitive.Portal>
            <SelectPrimitive.Content className="relative z-50 min-w-[8rem] max-h-96 rounded-lg border border-ink-900/15 bg-white p-1 shadow-lg focus:outline-none">
              <SelectPrimitive.Viewport className="p-1">
                <SelectPrimitive.Item value="all" className="relative flex cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none focus:bg-ink-900/5 focus:text-ink-900">All Types</SelectPrimitive.Item>
                <SelectPrimitive.Item value="PDF" className="relative flex cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none focus:bg-ink-900/5 focus:text-ink-900">PDF</SelectPrimitive.Item>
                <SelectPrimitive.Item value="SLIDES" className="relative flex cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none focus:bg-ink-900/5 focus:text-ink-900">Slides</SelectPrimitive.Item>
                <SelectPrimitive.Item value="VIDEO" className="relative flex cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none focus:bg-ink-900/5 focus:text-ink-900">Video</SelectPrimitive.Item>
                <SelectPrimitive.Item value="LINK" className="relative flex cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none focus:bg-ink-900/5 focus:text-ink-900">Link</SelectPrimitive.Item>
              </SelectPrimitive.Viewport>
            </SelectPrimitive.Content>
          </SelectPrimitive.Portal>
        </SelectPrimitive.Root>
      </div>

      {Object.entries(groupedByUnit).length === 0 ? (
        <div className="text-center py-12 text-ink-500">
          <FileText size={48} className="mx-auto mb-3 text-ink-300" />
          <p>No materials found for this course</p>
        </div>
      ) : (
        <div className="space-y-4">
          {Object.entries(groupedByUnit)
            .sort(([a], [b]) => Number(a) - Number(b))
            .map(([unitNo, unitMaterials]) => (
              <div key={unitNo} className="rounded-lg border border-ink-900/10 bg-white overflow-hidden">
                <div className="px-4 py-3 bg-limestone-50 border-b border-ink-900/10 font-medium text-ink-900">
                  Unit {unitNo}: {unitMaterials[0]?.unit_title || "—"}
                </div>
                <div className="divide-y divide-ink-900/10">
                  {unitMaterials.map((mat) => (
                    <div key={mat.id} className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-ink-900/5 transition-colors">
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <div className="p-2 rounded-lg bg-ink-100">
                          <MaterialTypeIcon type={mat.material_type} />
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-ink-900 truncate">{mat.title}</p>
                          <p className="text-xs text-ink-500 flex items-center gap-1">
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-ink-100 text-ink-600">{mat.material_type}</span>
                            <span>Uploaded {format(parseISO(mat.uploaded_at), "PP")}</span>
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {mat.material_type === "LINK" ? (
                          <a href={mat.file_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-3 py-1.5 rounded-pill border border-ink-900/15 bg-limestone-50 text-sm text-ink-700 hover:bg-ink-900/5 transition-colors">
                            <DoorOpen size={14} /> Open
                          </a>
                        ) : (
                          <a href={mat.file_url} download className="inline-flex items-center gap-1 px-3 py-1.5 rounded-pill border border-ink-900/15 bg-limestone-50 text-sm text-ink-700 hover:bg-ink-900/5 transition-colors">
                            <Download size={14} /> Download
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

function AssignmentsSubmissions({ institutionId }: { institutionId: number }) {
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [courseFilter, setCourseFilter] = React.useState<number | "all">("all");
  const [openDrawer, setOpenDrawer] = React.useState<Assignment | null>(null);

  const { data: courses } = useQuery({
    queryKey: ["student-courses", institutionId],
    queryFn: () => api.get<EnrolledCourse[]>(`${ROOT(institutionId)}/courses`).then((r) => r.data),
    enabled: !!institutionId,
  });

  const { data: assignments } = useQuery({
    queryKey: ["student-assignments", institutionId, courseFilter],
    queryFn: () => api.get<Assignment[]>(`${ROOT(institutionId)}/assignments`, { params: { course_id: courseFilter === "all" ? undefined : courseFilter } }).then((r) => r.data),
    enabled: !!institutionId,
  });

  const filteredAssignments = React.useMemo(() => {
    if (!assignments) return [];
    return assignments.filter((a) => statusFilter === "all" || (a.submission?.status ?? "ASSIGNED") === statusFilter);
  }, [assignments, statusFilter]);

  const getAssignmentStatus = (a: Assignment) => {
    if (!a.submission) return "ASSIGNED";
    return a.submission.status;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex gap-2" role="tablist">
          {["all", "ASSIGNED", "SUBMITTED", "LATE_SUBMITTED", "GRADED"].map((s) => (
            <button
              key={s}
              role="tab"
              aria-selected={statusFilter === s}
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-pill text-sm font-medium transition-colors ${
                statusFilter === s
                  ? "bg-ink-900 text-white"
                  : "text-ink-600 hover:bg-ink-900/5"
              }`}
            >
              {s === "all" ? "All" : s === "ASSIGNED" ? "Pending" : s === "LATE_SUBMITTED" ? "Late" : s}
            </button>
          ))}
        </div>
        <SelectPrimitive.Root value={courseFilter === "all" ? "all" : String(courseFilter)} onValueChange={(v: string) => setCourseFilter(v === "all" ? "all" : Number(v))} className="w-64 ml-auto">
          <SelectPrimitive.Trigger className="flex h-10 w-full items-center justify-between rounded-lg border border-ink-900/15 bg-white px-3 py-2 text-sm text-ink-900 placeholder:text-ink-400 focus:border-ink-900/30 focus:outline-none focus:ring-1 focus:ring-ink-900/10">
            <SelectPrimitive.Value placeholder="All courses" />
            <SelectPrimitive.Icon><ChevronDown size={16} /></SelectPrimitive.Icon>
          </SelectPrimitive.Trigger>
          <SelectPrimitive.Portal>
            <SelectPrimitive.Content className="relative z-50 min-w-[8rem] max-h-96 rounded-lg border border-ink-900/15 bg-white p-1 shadow-lg focus:outline-none">
              <SelectPrimitive.Viewport className="p-1">
                <SelectPrimitive.Item value="all" className="relative flex cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none focus:bg-ink-900/5 focus:text-ink-900">All Courses</SelectPrimitive.Item>
                {courses?.map((c) => (
                  <SelectPrimitive.Item key={c.id} value={String(c.id)} className="relative flex cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none focus:bg-ink-900/5 focus:text-ink-900">
                    <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
                      <SelectPrimitive.ItemIndicator><CheckCircle size={12} /></SelectPrimitive.ItemIndicator>
                    </span>
                    <SelectPrimitive.ItemText>{c.course_code} - {c.title}</SelectPrimitive.ItemText>
                  </SelectPrimitive.Item>
                ))}
              </SelectPrimitive.Viewport>
            </SelectPrimitive.Content>
          </SelectPrimitive.Portal>
        </SelectPrimitive.Root>
      </div>

      <DataTable<Assignment>
        rows={filteredAssignments}
        rowKey={(r) => r.id}
        loading={!assignments}
        emptyTitle="No assignments"
        emptyDescription={statusFilter !== "all" ? `No ${statusFilter.toLowerCase()} assignments` : undefined}
        columns={[
          {
            key: "title", header: "Assignment", className: "min-w-[200px]",
            render: (a) => (
              <div>
                <p className="font-medium text-ink-900 truncate">{a.title}</p>
                <p className="text-xs text-ink-500">{courses?.find(c => c.course_id === a.course_id)?.course_code || `Course ${a.course_id}`}</p>
              </div>
            ),
          },
          {
            key: "due_at", header: "Due Date", className: "w-48 tabular-nums",
            render: (a) => {
              const overdue = isPast(parseISO(a.due_at)) && getAssignmentStatus(a) !== "GRADED";
              return (
                <span className={overdue ? "text-rose-600 font-medium" : "text-ink-900"}>
                  {format(parseISO(a.due_at), "PP")}
                  {overdue && <AlertCircle size={12} className="ml-1 inline text-rose-500" />}
                </span>
              );
            },
          },
          {
            key: "max_marks", header: "Max Marks", className: "w-32 tabular-nums text-right",
            render: (a) => <span className="text-ink-900">{a.max_marks}</span>,
          },
          {
            key: "status", header: "Status", className: "w-40",
            render: (a) => <StatusBadgeWrapper status={getAssignmentStatus(a)} />,
          },
          {
            key: "score", header: "Score", className: "w-32 tabular-nums text-right",
            render: (a) => {
              if (a.submission?.marks_obtained !== undefined) {
                return <span className="font-medium text-emerald-600">{a.submission.marks_obtained} / {a.max_marks}</span>;
              }
              return <span className="text-ink-400">—</span>;
            },
          },
          {
            key: "actions", header: "", className: "w-24",
            render: (a) => (
              <Button variant="ghost" size="sm" onClick={() => setOpenDrawer(a)} className="p-1">
                <ChevronDown size={16} />
              </Button>
            ),
          },
        ] as DataTableColumn<Assignment>[]}
      />

      <DetailDrawer
        open={!!openDrawer}
        title={openDrawer?.title || "Assignment Details"}
        onClose={() => setOpenDrawer(null)}
      >
        {openDrawer && (
          <div className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-3">
                <p className="text-xs text-ink-500">Course</p>
                <p className="font-bold text-ink-900">{courses?.find(c => c.course_id === openDrawer.course_id)?.course_code || `Course ${openDrawer.course_id}`}</p>
              </div>
              <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-3">
                <p className="text-xs text-ink-500">Due Date</p>
                <p className={`font-bold tabular-nums ${isPast(parseISO(openDrawer.due_at)) ? "text-rose-600" : "text-ink-900"}`}>{format(parseISO(openDrawer.due_at), "PPp")}</p>
              </div>
              <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-3">
                <p className="text-xs text-ink-500">Max Marks</p>
                <p className="font-bold tabular-nums text-ink-900">{openDrawer.max_marks}</p>
              </div>
            </div>

            <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-4">
              <p className="text-xs text-ink-500 mb-2">Instructions</p>
              <p className="text-sm text-ink-900 whitespace-pre-wrap">{openDrawer.instructions || "No instructions provided."}</p>
            </div>

            <div className="pt-2 border-t border-ink-900/10">
              <p className="font-medium text-ink-900 mb-3">Your Submission</p>
              {openDrawer.submission ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <StatusBadgeWrapper status={openDrawer.submission.status} />
                    {openDrawer.submission.submitted_at && (
                      <span className="text-xs text-ink-500">Submitted {format(parseISO(openDrawer.submission.submitted_at), "PPp")}</span>
                    )}
                  </div>
                  {openDrawer.submission.file_url && (
                    <a href={openDrawer.submission.file_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-3 py-1.5 rounded-pill border border-ink-900/15 bg-limestone-50 text-sm text-ink-700 hover:bg-ink-900/5 transition-colors">
                      <FileText size={14} /> View Submission
                    </a>
                  )}
                  {openDrawer.submission.student_note && (
                    <div className="rounded-lg border border-ink-900/10 bg-white p-3">
                      <p className="text-xs text-ink-500 mb-1">Your Note</p>
                      <p className="text-sm text-ink-900">{openDrawer.submission.student_note}</p>
                    </div>
                  )}
                  {openDrawer.submission.marks_obtained !== undefined && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-xs text-emerald-700">Graded Score</p>
                          <p className="font-bold text-emerald-900 tabular-nums">{openDrawer.submission.marks_obtained} / {openDrawer.max_marks}</p>
                        </div>
                      </div>
                      {openDrawer.submission.faculty_feedback && (
                        <div className="mt-2 rounded border border-emerald-200 bg-white p-2">
                          <p className="text-xs text-emerald-700 mb-1">Faculty Feedback</p>
                          <p className="text-sm text-emerald-900">{openDrawer.submission.faculty_feedback}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <form onSubmit={async (e) => {
                  e.preventDefault();
                  const formData = new FormData(e.currentTarget);
                  try {
                    await api.post(`${ROOT(institutionId)}/assignments/${openDrawer.id}/submit`, {
                      file_url: formData.get("file_url"),
                      student_note: formData.get("student_note"),
                    });
                    setOpenDrawer(null);
                  } catch (err) {
                    console.error(err);
                  }
                }} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-ink-700 mb-1">Submission Link / File URL</label>
                    <Input name="file_url" placeholder="https://..." required />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-ink-700 mb-1">Note (optional)</label>
                    <textarea name="student_note" rows={3} placeholder="Any notes for the instructor..." className="flex min-h-[80px] w-full rounded-lg border border-ink-900/15 bg-white px-3 py-2 text-sm text-ink-900 placeholder:text-ink-400 focus:border-ink-900/30 focus:outline-none focus:ring-1 focus:ring-ink-900/10" />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => setOpenDrawer(null)}>Cancel</Button>
                    <Button type="submit" disabled={isPast(parseISO(openDrawer.due_at)) && !openDrawer.allow_late}>
                      {isPast(parseISO(openDrawer.due_at)) && !openDrawer.allow_late ? "Deadline Passed" : "Submit Assignment"}
                    </Button>
                  </div>
                  {isPast(parseISO(openDrawer.due_at)) && !openDrawer.allow_late && (
                    <p className="text-xs text-rose-600 flex items-center gap-1">
                      <AlertCircle size={12} /> Deadline has passed and late submission is not allowed.
                    </p>
                  )}
                </form>
              )}
            </div>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}

export function StudentCourses() {
  const { ws, loading } = useWorkspace();
  const { role } = usePermission();
  const institutionId = ws?.institutionId;

  if (loading || !institutionId) return <WorkspaceFrame role={role} ws={ws} loading={loading} title="My Courses" subtitle="Loading..." />;

  return (
    <WorkspaceFrame
      role={role}
      ws={ws}
      loading={loading}
      title="My Courses"
      subtitle="Enrolled courses, syllabus tracker, materials and assignments."
    >
      <TabsPrimitive.Root defaultValue="courses" className="w-full">
        <TabsPrimitive.List className="grid w-full grid-cols-3">
          <TabsPrimitive.Trigger value="courses"><BookOpen size={16} className="mr-2" /> Enrolled Courses</TabsPrimitive.Trigger>
          <TabsPrimitive.Trigger value="materials"><FileText size={16} className="mr-2" /> Study Materials</TabsPrimitive.Trigger>
          <TabsPrimitive.Trigger value="assignments"><FileText size={16} className="mr-2" /> Assignments</TabsPrimitive.Trigger>
        </TabsPrimitive.List>
        <TabsPrimitive.Content value="courses" className="mt-4">
          <EnrolledCourses institutionId={institutionId} />
        </TabsPrimitive.Content>
        <TabsPrimitive.Content value="materials" className="mt-4">
          <StudyMaterials institutionId={institutionId} />
        </TabsPrimitive.Content>
        <TabsPrimitive.Content value="assignments" className="mt-4">
          <AssignmentsSubmissions institutionId={institutionId} />
        </TabsPrimitive.Content>
      </TabsPrimitive.Root>
    </WorkspaceFrame>
  );
}