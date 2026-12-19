/** Tab 2 — Fast Class Attendance Register */
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar, BookOpen, Users } from "lucide-react";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import type {
  TimetableSlot,
  AttendanceEntry,
} from "./academics-types";
import {
  countAttendance,
  allMarked,
  formatDateShort,
  formatTimeRange,
  attendanceStatusTone,
} from "./academics-helpers";

interface AttendanceTabProps {
  timetable: { data?: TimetableSlot[] };
  selectedSlot: TimetableSlot | null;
  onSelectSlot: (slot: TimetableSlot) => void;
  attendanceDate: string;
  setAttendanceDate: (d: string) => void;
  attendanceSession: { data?: { id?: number; entries?: { student_id: number; status: "PRESENT" | "ABSENT" | "LATE" | "OD"; remark?: string; pre_tagged_od?: boolean }[]; status: string } | null; isLoading: boolean };
  studentRoster: { data?: { student_id: number; student_name: string; pre_tagged_od: boolean }[]; isLoading: boolean };
  submitAttendance: ReturnType<typeof import("@tanstack/react-query").useMutation<unknown, Error, { session_id: number; entries: AttendanceEntry[] }>>;
  confirmSubmit: boolean;
  setConfirmSubmit: (v: boolean) => void;
}

export function AttendanceTab({
  timetable,
  selectedSlot,
  onSelectSlot,
  attendanceDate,
  setAttendanceDate,
  attendanceSession,
  studentRoster,
  submitAttendance,
  confirmSubmit,
  setConfirmSubmit,
}: AttendanceTabProps) {
  const [entries, setEntries] = useState<Record<number, "PRESENT" | "ABSENT" | "LATE" | "OD">>({});
  const [remarks, setRemarks] = useState<Record<string, string>>({});

  useEffect(() => {
    if (attendanceSession.data?.entries?.length) {
      const newEntries: Record<number, "PRESENT" | "ABSENT" | "LATE" | "OD"> = {};
      const newRemarks: Record<string, string> = {};
      for (const e of attendanceSession.data.entries) {
        newEntries[e.student_id] = e.status as "PRESENT" | "ABSENT" | "LATE" | "OD";
        if (e.remark) newRemarks[String(e.student_id)] = e.remark;
      }
      setEntries(newEntries);
      setRemarks(newRemarks);
    } else if (studentRoster.data) {
      const newEntries: Record<number, "PRESENT" | "ABSENT" | "LATE" | "OD"> = {};
      for (const s of studentRoster.data) {
        newEntries[s.student_id] = s.pre_tagged_od ? "OD" : "PRESENT";
      }
      setEntries(newEntries);
      setRemarks({});
    }
  }, [attendanceSession.data, studentRoster.data, attendanceDate, selectedSlot?.id]);

  const [reopened, setReopened] = useState(false);
  useEffect(() => { setReopened(false); }, [selectedSlot?.id, attendanceDate, attendanceSession.data]);
  const isLocked = attendanceSession.data?.status === "LOCKED";
  const isSubmitted = (attendanceSession.data?.status === "SUBMITTED" && !reopened) || attendanceSession.data?.status === "LOCKED";
  const counts = countAttendance(
    Object.entries(entries).map(([student_id, status]) => ({
      student_id: Number(student_id),
      student_name: "",
      status: status as "PRESENT" | "ABSENT" | "LATE" | "OD",
      pre_tagged_od: false,
    }))
  );
  const total = studentRoster.data?.length ?? 0;
  const canSubmit = !isLocked && allMarked(
    Object.entries(entries).map(([student_id, status]) => ({
      student_id: Number(student_id),
      student_name: "",
      status,
      pre_tagged_od: false,
    }))
  );

  if (!selectedSlot) {
    return (
      <div className="rounded-xl bg-white p-8 text-center" style={{ border: "1px solid #e4e7ec" }}>
        <Users size={32} className="mx-auto text-ink-200" />
        <p className="mt-2 text-sm text-ink-500">Select a class from the Timetable tab to mark attendance.</p>
      </div>
    );
  }

  if (studentRoster.isLoading) return <CampusOsLoading label="Loading roster…" />;

  return (
    <div className="space-y-4">
      {/* Selector Bar */}
      <div className="flex flex-wrap items-center gap-4 rounded-xl bg-white p-4" style={{ border: "1px solid #e4e7ec" }}>
        <div className="flex items-center gap-2">
          <Calendar size={16} className="text-ink-400" />
          <label className="text-xs text-ink-600">Date</label>
          <Input
            type="date"
            value={attendanceDate}
            onChange={(e) => setAttendanceDate(e.target.value)}
            className="w-40"
            disabled={isSubmitted}
          />
        </div>
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <BookOpen size={16} className="text-ink-400" />
          <label className="text-xs text-ink-600">Class</label>
          <Select value={String(selectedSlot.id)} onValueChange={(v) => { const slot = timetable.data?.find((s) => s.id === Number(v)); if (slot) onSelectSlot(slot); }} disabled={isSubmitted}>
            <SelectTrigger className="w-full max-w-md">
              <SelectValue placeholder="Select class…" />
            </SelectTrigger>
            <SelectContent>
              {timetable.data?.map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>{s.course_name} · {s.batch_name} · {formatTimeRange(s.start_time, s.end_time)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {isLocked && <StatusBadge status="locked" label="Locked" />}
        {isSubmitted && !isLocked && <StatusBadge status="submitted" label="Submitted" />}
      </div>

      {/* Tally Pills */}
      <div className="flex flex-wrap gap-2">
        <TallyPill label="Total" value={total} tone="neutral" />
        <TallyPill label="Present" value={counts.PRESENT} tone="success" />
        <TallyPill label="Absent" value={counts.ABSENT} tone="danger" />
        <TallyPill label="Late" value={counts.LATE} tone="warning" />
        <TallyPill label="OD" value={counts.OD} tone="neutral" />
        {!isSubmitted && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const newEntries = { ...entries };
              for (const s of studentRoster.data ?? []) {
                if (!newEntries[s.student_id] || newEntries[s.student_id] === "ABSENT") {
                  newEntries[s.student_id] = "PRESENT";
                }
              }
              setEntries(newEntries);
            }}
            disabled={isSubmitted}
          >
            Mark All Remaining Present
          </Button>
        )}
      </div>

      {/* Student Roster Grid */}
      <div className="rounded-xl border border-ink-900/10 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-limestone-50 text-left text-xs uppercase tracking-wider text-ink-400">
              <th className="p-3 w-8">#</th>
              <th className="p-3">Student</th>
              <th className="p-3 w-48">Status</th>
              <th className="p-3">Remark</th>
            </tr>
          </thead>
          <tbody>
            {studentRoster.data?.map((student, idx) => {
              const currentStatus = entries[student.student_id] ?? (student.pre_tagged_od ? "OD" : "PRESENT");
              const isODPreTagged = student.pre_tagged_od && currentStatus === "OD";
              return (
                <tr key={student.student_id} className={`border-t ${isODPreTagged ? "bg-emerald-50" : ""}`} style={{ borderTopColor: "#f1f3f5" }}>
                  <td className="p-3 text-ink-500">{idx + 1}</td>
                  <td className="p-3 font-medium text-ink-900">
                    {student.student_name}
                    {isODPreTagged && <span className="ml-2 text-xs px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700">OD</span>}
                  </td>
                  <td className="p-3">
                    <div className="flex gap-1" role="radiogroup" aria-label={`Attendance for ${student.student_name}`}>
                      {(["PRESENT", "ABSENT", "LATE", "OD"] as const).map((status) => (
                        <button
                          key={status}
                          type="button"
                          role="radio"
                          aria-checked={currentStatus === status}
                          disabled={isSubmitted}
                          onClick={() => setEntries((prev) => ({ ...prev, [student.student_id]: status }))}
                          className={`px-2 py-1 text-[11px] rounded transition ${currentStatus === status ? "font-semibold text-white" : "text-ink-600 hover:bg-ink-900/5"}`}
                          style={{
                            backgroundColor: currentStatus === status
                              ? attendanceStatusTone(status) === "success" ? "#10b981"
                              : attendanceStatusTone(status) === "danger" ? "#ef4444"
                              : attendanceStatusTone(status) === "warning" ? "#f59e0b"
                              : "#6b7280"
                              : "transparent",
                          }}
                        >
                          {status === "PRESENT" && "P"}
                          {status === "ABSENT" && "A"}
                          {status === "LATE" && "L"}
                          {status === "OD" && "OD"}
                        </button>
                      ))}
                    </div>
                  </td>
                  <td className="p-3">
                    <Input
                      value={remarks[String(student.student_id)] ?? ""}
                      onChange={(e) => setRemarks((prev) => ({ ...prev, [String(student.student_id)]: e.target.value }))}
                      placeholder="Optional"
                      disabled={isSubmitted}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Actions */}
      {!isSubmitted && (
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setConfirmSubmit(true)} disabled={!canSubmit || submitAttendance.isPending}>
            {submitAttendance.isPending ? "Submitting…" : "Submit Attendance"}
          </Button>
        </div>
      )}

      {isSubmitted && !isLocked && (
        <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          Attendance submitted. <Button variant="ghost" size="sm" className="p-0" onClick={() => setReopened(true)}>Reopen to edit</Button>
        </div>
      )}

      <ConfirmModal
        open={confirmSubmit}
        title="Submit Attendance?"
        message={<p>This will lock the register for <strong>{selectedSlot.course_name} · {selectedSlot.batch_name}</strong> on {formatDateShort(attendanceDate)}. <strong>{counts.ABSENT} student{counts.ABSENT !== 1 ? "s" : ""}</strong> marked absent.</p>}
        confirmLabel="Submit"
        danger
        pending={submitAttendance.isPending}
        onConfirm={() => {
          submitAttendance.mutate({
            session_id: attendanceSession.data?.id ?? 0,
            entries: Object.entries(entries).map(([student_id_str, status]) => {
              const student_id = parseInt(student_id_str, 10);
              return {
                student_id,
                student_name: studentRoster.data?.find((s) => s.student_id === student_id)?.student_name ?? "",
                status,
                remark: remarks[student_id_str],
                pre_tagged_od: studentRoster.data?.find((s) => s.student_id === student_id)?.pre_tagged_od ?? false,
              };
            }),
          });
          setConfirmSubmit(false);
        }}
        onCancel={() => setConfirmSubmit(false)}
      />
    </div>
  );
}

function TallyPill({ label, value, tone }: { label: string; value: number; tone: "success" | "warning" | "danger" | "neutral" }) {
  const colors: Record<string, string> = {
    success: "bg-emerald-100 text-emerald-800",
    warning: "bg-amber-100 text-amber-800",
    danger: "bg-rose-100 text-rose-800",
    neutral: "bg-slate-100 text-slate-800",
  };
  return (
    <div className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold ${colors[tone]}`}>
      <span>{label}</span>
      <span className="tabular-nums font-bold">{value}</span>
    </div>
  );
}