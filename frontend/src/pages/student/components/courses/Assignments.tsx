import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNowStrict, isValid, parseISO } from "date-fns";
import { AlertCircle, ChevronRight, FileText } from "lucide-react";
import { api } from "@/api/axios";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { fmtDate, QueryBoundary, studentRoot } from "../academics/student-ui";
import { useEnrolledCourses } from "./courses-shared";

interface Submission {
  status: string;
  submitted_at: string | null;
  marks_obtained: number | null;
  faculty_feedback: string | null;
  needs_revision?: boolean;
}

interface Assignment {
  id: number;
  course_id: number;
  title: string;
  instructions: string | null;
  due_at: string;
  max_marks: number | null;
  allow_late: boolean;
  status?: string;
  submission: Submission | null;
}

const FILTERS = [["all", "All"], ["ASSIGNED", "Pending"], ["RETURNED", "Returned"], ["SUBMITTED", "Submitted"], ["LATE_SUBMITTED", "Late"], ["GRADED", "Graded"]] as const;
const statusOf = (a: Assignment) => (a.submission?.needs_revision ? "RETURNED" : a.submission?.status ?? "ASSIGNED");
const isOverdue = (a: Assignment) => {
  const due = new Date(a.due_at).getTime();
  return Number.isFinite(due) && due < Date.now();
};
const dueIn = (a: Assignment) => {
  const due = parseISO(a.due_at);
  return isValid(due) ? formatDistanceToNowStrict(due, { addSuffix: true }) : "";
};
const maxMarks = (a: Assignment) => (typeof a.max_marks === "number" ? a.max_marks : 0);

function SubmitForm({ institutionId, assignment, onDone, resubmit = false }: { institutionId: number; assignment: Assignment; onDone: () => void; resubmit?: boolean }) {
  const client = useQueryClient();
  const [fileUrl, setFileUrl] = React.useState("");
  const [note, setNote] = React.useState("");
  const blocked = isOverdue(assignment) && !assignment.allow_late && !resubmit;
  const submit = useMutation({
    mutationFn: () =>
      api.post(`${studentRoot(institutionId)}/assignments/${assignment.id}/submit`, {
        file_url: fileUrl || null,
        student_note: note || null,
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["student-assignments", institutionId] });
      onDone();
    },
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit.mutate(); }} className="space-y-4">
      <div>
        <label className="mb-1 block text-sm font-medium text-ink-700">Submission link / file URL</label>
        <Input value={fileUrl} onChange={(e) => setFileUrl(e.target.value)} placeholder="https://..." required />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-ink-700">Note (optional)</label>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="Any notes for the instructor..." />
      </div>
      {submit.isError && <p role="alert" className="text-sm text-rose-600">{errorMessage(submit.error, "Could not submit the assignment.")}</p>}
      {blocked && <p className="flex items-center gap-1 text-xs text-rose-600"><AlertCircle size={12} /> Deadline has passed and late submission is not allowed.</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onDone}>Cancel</Button>
        <Button type="submit" disabled={blocked || submit.isPending}>{blocked ? "Deadline passed" : submit.isPending ? "Submitting..." : "Submit assignment"}</Button>
      </div>
    </form>
  );
}

export function Assignments({ institutionId }: { institutionId: number }) {
  const [status, setStatus] = React.useState("all");
  const [courseId, setCourseId] = React.useState("all");
  const [open, setOpen] = React.useState<Assignment | null>(null);
  const courses = useEnrolledCourses(institutionId);
  const query = useQuery({
    queryKey: ["student-assignments", institutionId, courseId],
    queryFn: () =>
      api
        .get<Assignment[]>(`${studentRoot(institutionId)}/assignments`, { params: { course_id: courseId === "all" ? undefined : Number(courseId) } })
        .then((r) => r.data),
  });
  const courseList = Array.isArray(courses.data) ? courses.data : [];
  const rows = (Array.isArray(query.data) ? query.data : []).filter((a) => status === "all" || statusOf(a) === status);
  const codeOf = (id: number) => courseList.find((c) => c.course_id === id)?.course_code || `Course ${id}`;

  const columns: DataTableColumn<Assignment>[] = [
    { key: "title", header: "Assignment", className: "min-w-[200px]", render: (a) => (<div><p className="truncate font-medium text-ink-900">{a.title}</p><p className="text-xs text-ink-500">{codeOf(a.course_id)}</p></div>) },
    { key: "due_at", header: "Due", className: "tabular-nums", render: (a) => (<div><span className={isOverdue(a) && statusOf(a) === "ASSIGNED" ? "font-medium text-rose-600" : "text-ink-900"}>{fmtDate(a.due_at)}</span>{statusOf(a) === "ASSIGNED" && dueIn(a) ? <span className="block text-xs text-ink-500">{dueIn(a)}</span> : null}</div>) },
    { key: "max_marks", header: "Max marks", className: "text-right tabular-nums", render: (a) => maxMarks(a) },
    { key: "status", header: "Status", render: (a) => <StatusBadge status={statusOf(a)} label={statusOf(a).replace(/_/g, " ").toLowerCase()} /> },
    { key: "score", header: "Score", className: "text-right tabular-nums", render: (a) => (typeof a.submission?.marks_obtained === "number" ? `${a.submission.marks_obtained} / ${maxMarks(a)}` : "—") },
    { key: "actions", header: "", render: (a) => <Button variant="ghost" size="sm" aria-label={`Open ${a.title}`} onClick={() => setOpen(a)}><ChevronRight size={16} /></Button> },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex flex-wrap gap-2" role="tablist">
          {FILTERS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={status === value}
              onClick={() => setStatus(value)}
              className={`rounded-full px-3 py-1.5 text-sm font-medium ${status === value ? "bg-ink-900 text-white" : "text-ink-600 hover:bg-ink-900/5"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="ml-auto w-64">
          <Select value={courseId} onValueChange={setCourseId}>
            <SelectTrigger><SelectValue placeholder="All courses" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All courses</SelectItem>
              {courseList.map((c) => <SelectItem key={c.id} value={String(c.course_id)}>{c.course_code || "Course"} - {c.title || "Untitled"}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>
      <QueryBoundary query={query} label="your assignments">
        <DataTable<Assignment> rows={rows} rowKey={(r) => r.id} emptyTitle="No assignments" columns={columns} />
      </QueryBoundary>
      <DetailDrawer open={!!open} title={open?.title || "Assignment"} onClose={() => setOpen(null)}>
        {open && (
          <div className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-3"><p className="text-xs text-ink-500">Course</p><p className="font-bold text-ink-900">{codeOf(open.course_id)}</p></div>
              <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-3"><p className="text-xs text-ink-500">Due</p><p className="font-bold tabular-nums text-ink-900">{fmtDate(open.due_at, "PPp")}</p></div>
              <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-3"><p className="text-xs text-ink-500">Max marks</p><p className="font-bold tabular-nums text-ink-900">{maxMarks(open)}</p></div>
            </div>
            <div className="rounded-lg border border-ink-900/10 bg-limestone-50 p-4">
              <p className="mb-2 text-xs text-ink-500">Instructions</p>
              <p className="whitespace-pre-wrap text-sm text-ink-900">{open.instructions || "No instructions provided."}</p>
            </div>
            <div className="border-t border-ink-900/10 pt-2">
              <p className="mb-3 flex items-center gap-1 font-medium text-ink-900"><FileText size={14} /> Your submission</p>
              {open.submission && !open.submission.needs_revision ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <StatusBadge status={open.submission.status} label={open.submission.status.replace(/_/g, " ").toLowerCase()} />
                    <span className="text-xs text-ink-500">Submitted {fmtDate(open.submission.submitted_at, "PPp")}</span>
                  </div>
                  {typeof open.submission.marks_obtained === "number" && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                      <p className="text-xs text-emerald-700">Graded score</p>
                      <p className="font-bold tabular-nums text-emerald-900">{open.submission.marks_obtained} / {maxMarks(open)}</p>
                      {open.submission.faculty_feedback && <p className="mt-2 text-sm text-emerald-900">{open.submission.faculty_feedback}</p>}
                    </div>
                  )}
                </div>
              ) : open.status === "CLOSED" ? (
                <p className="text-sm text-ink-600">This assignment is closed and no longer accepts submissions.</p>
              ) : (
                <div className="space-y-3">
                  {open.submission?.needs_revision ? (
                    <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                      <p className="font-medium">Returned for revision</p>
                      {open.submission.faculty_feedback ? <p className="mt-1">{open.submission.faculty_feedback}</p> : null}
                    </div>
                  ) : null}
                  <SubmitForm institutionId={institutionId} assignment={open} resubmit={!!open.submission?.needs_revision} onDone={() => setOpen(null)} />
                </div>
              )}
            </div>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}
