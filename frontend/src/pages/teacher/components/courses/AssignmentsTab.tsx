/** Tab 3 — Assignments & Evaluation Desk: filters, create modal, assignments table and the grading drawer. */
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { AssignmentModal } from "./AssignmentModal";
import { keys, setAssignmentStatus } from "./courses-api";
import { formatDateTime, formatGradedProgress, formatSubmissionProgress, sortAssignments } from "./courses-helpers";
import { ASSIGNMENT_STATUS_LABELS, type AssignedCourse, type AssignmentStatus, type TeacherAssignment } from "./courses-types";
import { SelectBox } from "./Fields";
import { SubmissionsDrawer } from "./SubmissionsDrawer";

const STATUSES = (Object.keys(ASSIGNMENT_STATUS_LABELS) as AssignmentStatus[]).map((s) => ({ value: s, label: ASSIGNMENT_STATUS_LABELS[s] }));
const NEXT: Record<AssignmentStatus, { to: "PUBLISHED" | "CLOSED"; label: string }> = {
  DRAFT: { to: "PUBLISHED", label: "Publish" }, PUBLISHED: { to: "CLOSED", label: "Close" }, CLOSED: { to: "PUBLISHED", label: "Reopen" },
};

export function AssignmentsTab({ iid, courses, assignments }: { iid: number; courses: readonly AssignedCourse[]; assignments: readonly TeacherAssignment[] }) {
  const client = useQueryClient();
  const [courseId, setCourseId] = useState("");
  const [status, setStatus] = useState("");
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);

  const move = useMutation({
    mutationFn: (a: TeacherAssignment) => setAssignmentStatus(iid, a.id, NEXT[a.status].to),
    onSuccess: () => void client.invalidateQueries({ queryKey: keys.assignments(iid) }),
  });
  const rows = sortAssignments(assignments.filter((a) => (!courseId || String(a.course_id) === courseId) && (!status || a.status === status)));
  const open = assignments.find((a) => a.id === openId) ?? null;

  const columns: DataTableColumn<TeacherAssignment>[] = [
    { key: "title", header: "Title", render: (a) => <span className="font-medium text-ink-900">{a.title}</span> },
    { key: "course_name", header: "Course / Batch", render: (a) => (<span>{a.course_name}<span className="block text-xs text-ink-500">{a.batch_name}</span></span>) },
    { key: "due_at", header: "Due", render: (a) => formatDateTime(a.due_at) },
    { key: "submitted_count", header: "Submissions", render: (a) => <span className="tabular-nums">{formatSubmissionProgress(a)}</span> },
    { key: "graded_count", header: "Graded", render: (a) => <span className="tabular-nums">{formatGradedProgress(a)}</span> },
    { key: "status", header: "Status", render: (a) => <StatusBadge status={a.status.toLowerCase()} label={ASSIGNMENT_STATUS_LABELS[a.status]} /> },
    {
      key: "id", header: "", className: "w-24 text-right",
      render: (a) => (
        <Button type="button" size="sm" variant="outline" disabled={move.isPending} aria-label={`${NEXT[a.status].label} ${a.title}`}
          onClick={(e) => { e.stopPropagation(); move.mutate(a); }}>{NEXT[a.status].label}</Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-56"><SelectBox aria-label="Course" value={courseId} placeholder="All courses" options={courses.map((c) => ({ value: c.course_id, label: `${c.course_code} · ${c.course_name}` }))} onChange={(e) => setCourseId(e.target.value)} /></div>
        <div className="w-40"><SelectBox aria-label="Status" value={status} placeholder="All statuses" options={STATUSES} onChange={(e) => setStatus(e.target.value)} /></div>
        <Button type="button" className="ml-auto" disabled={!courses.length} onClick={() => setCreating(true)}><Plus size={14} aria-hidden="true" /> Create Assignment</Button>
      </div>
      {move.isError ? <p role="alert" className="text-sm text-rose-600">{errorMessage(move.error, "Could not change the assignment status.")}</p> : null}
      <DataTable<TeacherAssignment> rows={rows} rowKey={(a) => a.id} columns={columns} searchKeys={["title", "course_name"]} searchPlaceholder="Search assignments…"
        onRowClick={(a) => setOpenId(a.id)} emptyTitle="No assignments" emptyDescription="Create an assignment and it shows up here with live grading progress." />
      <AssignmentModal iid={iid} open={creating} courses={courses} defaultCourseId={courseId ? Number(courseId) : null} onClose={() => setCreating(false)} />
      <SubmissionsDrawer iid={iid} assignment={open} onClose={() => setOpenId(null)} />
    </div>
  );
}
