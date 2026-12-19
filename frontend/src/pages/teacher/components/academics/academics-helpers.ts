/**
 * Teacher Academics helpers — derived data and formatting for the 4-tab workspace.
 */
import type {
  TimetableSlot,
  AttendanceEntry,
  StudentLeaveRequest,
  LectureSessionLog,
} from "./academics-types";

/** Safe number formatter — returns 0 for null/undefined/NaN. */
export function n(x: number | null | undefined): number {
  return Number.isFinite(x as number) ? (x as number) : 0;
}

/** Get today's day index (1=Mon, 6=Sat, 0=Sun->7). */
export function todayDayIndex(): number {
  const day = new Date().getDay(); // 0=Sun ... 6=Sat
  return day === 0 ? 7 : day;
}

/** Get day name from index. */
export function dayName(index: number): string {
  const names = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return names[index] ?? "";
}

/** Format time HH:MM to h:mm A. */
export function formatTimeHHMM(time: string): string {
  if (!time) return "";
  const [h, m] = time.split(":");
  const hour = parseInt(h, 10);
  const ampm = hour >= 12 ? "PM" : "AM";
  const hour12 = hour % 12 || 12;
  return `${hour12}:${m} ${ampm}`;
}

/** Format time range. */
export function formatTimeRange(start: string, end: string): string {
  return `${formatTimeHHMM(start)} – ${formatTimeHHMM(end)}`;
}

/** Filter timetable slots for a specific day. */
export function slotsForDay(slots: TimetableSlot[], dayIndex: number): TimetableSlot[] {
  return slots
    .filter((s) => s.day_of_week === dayIndex)
    .sort((a, b) => a.period_no - b.period_no);
}

/** Get today's timetable slots. */
export function todaySlots(slots: TimetableSlot[]): TimetableSlot[] {
  return slotsForDay(slots, todayDayIndex());
}

/** Get current/next class based on current time. */
export function currentOrNextClass(slots: TimetableSlot[]): TimetableSlot | null {
  const now = new Date();
  const todayIdx = todayDayIndex();
  const todays = slotsForDay(slots, todayIdx);

  // Find current class
  const current = todays.find((s) => {
    const [startH, startM] = s.start_time.split(":").map(Number);
    const [endH, endM] = s.end_time.split(":").map(Number);
    const start = new Date();
    start.setHours(startH, startM, 0, 0);
    const end = new Date();
    end.setHours(endH, endM, 0, 0);
    return now >= start && now <= end;
  });

  if (current) return current;

  // Find next class
  return todays.find((s) => {
    const [startH, startM] = s.start_time.split(":").map(Number);
    const start = new Date();
    start.setHours(startH, startM, 0, 0);
    return now < start;
  }) ?? null;
}

/** Count attendance entries by status. */
export function countAttendance(entries: AttendanceEntry[]): Record<"PRESENT" | "ABSENT" | "LATE" | "OD", number> {
  const counts = { PRESENT: 0, ABSENT: 0, LATE: 0, OD: 0 };
  for (const e of entries) {
    counts[e.status]++;
  }
  return counts;
}

/** Check if all entries have a status (no blanks). */
export function allMarked(entries: AttendanceEntry[]): boolean {
  return entries.length > 0 && entries.every((e) => e.status.length > 0);
}

/** Generate a new attendance entry for a student. */
export function createAttendanceEntry(studentId: number, studentName: string, preTaggedOd: boolean): AttendanceEntry {
  return {
    student_id: studentId,
    student_name: studentName,
    status: preTaggedOd ? "OD" : "PRESENT",
    pre_tagged_od: preTaggedOd,
  };
}

/** Format date for display (DD MMM). */
export function formatDateShort(dateStr: string): string {
  if (!dateStr) return "";
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

/** Format date for input (YYYY-MM-DD). */
export function formatDateInput(dateStr: string): string {
  if (!dateStr) return "";
  return dateStr.split("T")[0];
}

/** Get today as YYYY-MM-DD. */
export function todayISO(): string {
  const now = new Date();
  return now.toISOString().split("T")[0];
}

/** Sort lecture logs by date descending. */
export function sortLectureLogs(logs: LectureSessionLog[]): LectureSessionLog[] {
  return [...logs].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

/** Group lecture logs by course. */
export function groupLogsByCourse(logs: LectureSessionLog[]): Map<number, LectureSessionLog[]> {
  const map = new Map<number, LectureSessionLog[]>();
  for (const log of logs) {
    const arr = map.get(log.course_id) ?? [];
    arr.push(log);
    map.set(log.course_id, arr);
  }
  return map;
}

/** Filter leave requests by status. */
export function filterLeavesByStatus(leaves: StudentLeaveRequest[], status: "PENDING" | "APPROVED" | "REJECTED" | "all"): StudentLeaveRequest[] {
  if (status === "all") return leaves;
  return leaves.filter((l) => l.status === status);
}

/** Get leave status tone for badge. */
export function leaveStatusTone(status: string): "success" | "warning" | "danger" | "neutral" {
  switch (status) {
    case "APPROVED":
      return "success";
    case "PENDING":
      return "warning";
    case "REJECTED":
      return "danger";
    default:
      return "neutral";
  }
}

/** Get attendance status tone for badge. */
export function attendanceStatusTone(status: string): "success" | "warning" | "danger" | "neutral" {
  switch (status) {
    case "PRESENT":
      return "success";
    case "ABSENT":
      return "danger";
    case "LATE":
      return "warning";
    case "OD":
      return "neutral";
    default:
      return "neutral";
  }
}

/** Get attendance pill label. */
export function attendancePillLabel(status: "PENDING" | "SUBMITTED" | "LOCKED"): string {
  switch (status) {
    case "SUBMITTED":
      return "Marked";
    case "LOCKED":
      return "Locked";
    default:
      return "Pending";
  }
}

/** Get attendance pill tone. */
export function attendancePillTone(status: "PENDING" | "SUBMITTED" | "LOCKED"): "warning" | "success" | "neutral" {
  switch (status) {
    case "SUBMITTED":
    case "LOCKED":
      return "success";
    default:
      return "warning";
  }
}