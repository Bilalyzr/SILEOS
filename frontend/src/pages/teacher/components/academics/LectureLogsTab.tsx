/** Tab 3 — Lecture & Session Delivery Logs */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, CheckCircle, XCircle } from "lucide-react";
import { DataTable } from "@/components/shared/DataTable";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CampusOsLoading, CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import type { LectureSessionLog, AssignedCourse, SyllabusUnit } from "./academics-types";
import type { UseMutationResult } from "@tanstack/react-query";
import { sortLectureLogs, formatDateShort } from "./academics-helpers";

interface LectureLogsTabProps {
  iid: number;
  lectureLogs: { data?: LectureSessionLog[]; isLoading: boolean; isError: boolean; error: unknown; refetch: () => void };
  syllabusUnits: { data?: SyllabusUnit[] };
  assignedCourses: { data?: AssignedCourse[] };
  logLecture: UseMutationResult<unknown, Error, { course_id: number; batch_id: number; date: string; unit_id: number | null; topic_covered: string; delivery_mode: "LECTURE" | "LAB" | "TUTORIAL"; notes: string; mark_unit_completed: boolean }>;
  logLectureOpen: boolean;
  setLogLectureOpen: (v: boolean) => void;
  logLectureForm: {
    course_id: string;
    batch_id: string;
    date: string;
    unit_id: string;
    topic_covered: string;
    delivery_mode: "LECTURE" | "LAB" | "TUTORIAL";
    notes: string;
    mark_unit_completed: boolean;
  };
  setLogLectureForm: (v: any) => void;
}

export function LectureLogsTab({
  iid,
  lectureLogs,
  syllabusUnits,
  assignedCourses,
  logLecture,
  logLectureOpen,
  setLogLectureOpen,
  logLectureForm,
  setLogLectureForm,
}: LectureLogsTabProps) {
  const [filterCourse, setFilterCourse] = useState<string>("all");

  if (lectureLogs.isLoading) return <CampusOsLoading label="Loading lecture logs…" />;
  if (lectureLogs.isError) return <CampusOsError message={String(lectureLogs.error)} retry={() => lectureLogs.refetch()} />;

  const logs = lectureLogs.data ?? [];
  const filteredLogs = filterCourse === "all" ? logs : logs.filter((l) => String(l.course_id) === filterCourse);
  const sortedLogs = sortLectureLogs(filteredLogs);

  return (
    <div className="space-y-4">
      {/* Header with Log button */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-ink-900">Lecture & Session Logs</h3>
          <p className="text-sm text-ink-500">{logs.length} session{logs.length !== 1 ? "s" : ""} delivered</p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={filterCourse} onValueChange={setFilterCourse}>
            <SelectTrigger className="w-56">
              <SelectValue placeholder="All courses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All courses</SelectItem>
              {assignedCourses.data?.map((c) => (
                <SelectItem key={c.course_id} value={String(c.course_id)}>{c.course_name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <PermissionGate permission="academics.sessions.manage">
            <Button onClick={() => setLogLectureOpen(true)}><Plus size={16} /> Log Session</Button>
          </PermissionGate>
        </div>
      </div>

      {/* Logs Table */}
      <DataTable<LectureSessionLog>
        rows={sortedLogs}
        loading={lectureLogs.isLoading}
        rowKey={(r) => r.id}
        searchKeys={["topic_covered", "course_name", "batch_name"]}
        searchPlaceholder="Search topic, course, batch…"
        columns={[
          { key: "date", header: "Date", render: (r) => formatDateShort(r.date) },
          { key: "course_name", header: "Course" },
          { key: "batch_name", header: "Batch" },
          { key: "unit_title", header: "Unit", render: (r) => r.unit_title || "—" },
          { key: "topic_covered", header: "Topic Covered" },
          { key: "delivery_mode", header: "Mode", render: (r) => <StatusBadge status={r.delivery_mode.toLowerCase()} label={r.delivery_mode} /> },
          { key: "unit_completed", header: "Unit Done", render: (r) => r.unit_completed ? <CheckCircle size={14} className="text-emerald-600" /> : <XCircle size={14} className="text-slate-400" /> },
          { key: "notes", header: "Notes", render: (r) => r.notes ? <span className="text-ink-500 max-w-xs truncate block">{r.notes}</span> : <span className="text-ink-300">—</span> },
        ]}
        exportCsv={{ filename: `lecture-logs-${iid}` }}
        emptyTitle="No lecture logs"
        emptyDescription="Start logging your sessions to track syllabus coverage."
      />

      {/* Log Lecture Modal */}
      <DetailDrawer
        open={logLectureOpen}
        title="Log Lecture Session"
        onClose={() => setLogLectureOpen(false)}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setLogLectureOpen(false)}>Cancel</Button>
            <Button onClick={() => {
              const formData = {
                ...logLectureForm,
                course_id: parseInt(logLectureForm.course_id, 10),
                batch_id: parseInt(logLectureForm.batch_id, 10),
                unit_id: logLectureForm.unit_id ? parseInt(logLectureForm.unit_id, 10) : null,
              };
              logLecture.mutate(formData);
            }} disabled={logLecture.isPending}>
              {logLecture.isPending ? "Saving…" : "Save Session"}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs text-ink-600">
              <span className="mb-1 block">Course / Batch *</span>
              <Select value={logLectureForm.course_id} onValueChange={(v) => setLogLectureForm({ ...logLectureForm, course_id: v, batch_id: assignedCourses.data?.find((c) => String(c.course_id) === v)?.batch_id ?? "" })}>
                <SelectTrigger>
                  <SelectValue placeholder="Select course" />
                </SelectTrigger>
                <SelectContent>
                  {assignedCourses.data?.map((c) => (
                    <SelectItem key={c.course_id} value={String(c.course_id)}>{c.course_name} · {c.batch_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <label className="block text-xs text-ink-600">
              <span className="mb-1 block">Date *</span>
              <Input type="date" value={logLectureForm.date} onChange={(e) => setLogLectureForm({ ...logLectureForm, date: e.target.value })} />
            </label>
          </div>

          <label className="block text-xs text-ink-600">
            <span className="mb-1 block">Syllabus Unit</span>
            <Select value={logLectureForm.unit_id} onValueChange={(v) => setLogLectureForm({ ...logLectureForm, unit_id: v })}>
              <SelectTrigger>
                <SelectValue placeholder="Select unit (optional)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">No unit selected</SelectItem>
                {syllabusUnits.data?.map((u) => (
                  <SelectItem key={u.id} value={String(u.id)}>Unit {u.unit_no}: {u.title}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>

          <label className="block text-xs text-ink-600">
            <span className="mb-1 block">Topic Covered *</span>
            <Input value={logLectureForm.topic_covered} onChange={(e) => setLogLectureForm({ ...logLectureForm, topic_covered: e.target.value })} placeholder="e.g., Introduction to Thermodynamics" />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs text-ink-600">
              <span className="mb-1 block">Delivery Mode *</span>
              <Select value={logLectureForm.delivery_mode} onValueChange={(v) => setLogLectureForm({ ...logLectureForm, delivery_mode: v as "LECTURE" | "LAB" | "TUTORIAL" })}>
                <SelectTrigger>
                  <SelectValue placeholder="Select mode" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="LECTURE">Lecture</SelectItem>
                  <SelectItem value="LAB">Lab</SelectItem>
                  <SelectItem value="TUTORIAL">Tutorial</SelectItem>
                </SelectContent>
              </Select>
            </label>
            <label className="block text-xs text-ink-600">
              <span className="mb-1 block">Mark Unit Completed</span>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={logLectureForm.mark_unit_completed}
                  onChange={(e) => setLogLectureForm({ ...logLectureForm, mark_unit_completed: e.target.checked })}
                  className="rounded border-ink-900/30"
                />
                <span className="text-sm text-ink-700">Update syllabus progress</span>
              </label>
            </label>
          </div>

          <label className="block text-xs text-ink-600">
            <span className="mb-1 block">Notes</span>
            <textarea
              rows={3}
              className="w-full rounded-lg border border-ink-900/15 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              value={logLectureForm.notes}
              onChange={(e) => setLogLectureForm({ ...logLectureForm, notes: e.target.value })}
              placeholder="Optional notes…"
            />
          </label>
        </div>
      </DetailDrawer>
    </div>
  );
}