/** Teacher Courses helpers — pure derived data, validation and formatting for the 3-tab workspace. */
import type { AssignedCourse, MaterialType, StudentSubmission, StudyMaterial, SubmissionStatus, SyllabusUnit, TeacherAssignment } from "./courses-types";

/** Safe number: 0 for null/undefined/NaN. */
export function n(x: number | null | undefined): number {
  return Number.isFinite(x as number) ? (x as number) : 0;
}

/** "3 / 5 Units — 60%". */
export function formatSyllabusProgress(c: Pick<AssignedCourse, "syllabus_completed_units" | "syllabus_total_units">): string {
  const done = n(c.syllabus_completed_units);
  const total = n(c.syllabus_total_units);
  return `${done} / ${total} Units — ${total > 0 ? Math.round((done * 100) / total) : 0}%`;
}

export const sortSyllabusUnits = (units: readonly SyllabusUnit[]): SyllabusUnit[] => [...units].sort((a, b) => a.unit_no - b.unit_no);

export function filterMaterials(rows: readonly StudyMaterial[], courseId: number | null, unitId: number | null, type: MaterialType | null): StudyMaterial[] {
  return rows.filter((m) => (!courseId || m.course_id === courseId) && (!unitId || m.unit_id === unitId) && (!type || m.material_type === type));
}

export const sortMaterials = (rows: readonly StudyMaterial[]): StudyMaterial[] =>
  [...rows].sort((a, b) => new Date(b.uploaded_at).getTime() - new Date(a.uploaded_at).getTime());

export const sortAssignments = (rows: readonly TeacherAssignment[]): TeacherAssignment[] =>
  [...rows].sort((a, b) => new Date(b.due_at).getTime() - new Date(a.due_at).getTime());

export const filterSubmissions = (rows: readonly StudentSubmission[], status: SubmissionStatus | "all"): StudentSubmission[] =>
  status === "all" ? [...rows] : rows.filter((s) => s.status === status);

/** Work a teacher still has to mark: handed in (on time or late) and not yet graded or returned. */
export const needsGrading = (s: Pick<StudentSubmission, "status">): boolean => s.status === "SUBMITTED" || s.status === "LATE";

/** The next ungraded submission after `currentId` (wraps round), or null when nothing is left. */
export function nextUngraded(rows: readonly StudentSubmission[], currentId: number | null): StudentSubmission | null {
  if (!rows.length) return null;
  const from = Math.max(0, rows.findIndex((r) => r.student_id === currentId) + 1);
  for (let i = 0; i < rows.length; i++) {
    const row = rows[(from + i) % rows.length];
    if (row.student_id !== currentId && needsGrading(row)) return row;
  }
  return null;
}

/** Marks typed into the grade box: empty, NaN, negative or above the maximum are refused. */
export function validateGrade(raw: string | number, maxMarks: number): { valid: boolean; value?: number; error?: string } {
  const text = String(raw).trim();
  if (!text) return { valid: false, error: "Enter the marks" };
  const value = Number(text);
  if (!Number.isFinite(value)) return { valid: false, error: "Enter a valid number" };
  if (value < 0) return { valid: false, error: "Marks cannot be negative" };
  if (value > maxMarks) return { valid: false, error: `Marks cannot exceed ${maxMarks}` };
  return { valid: true, value };
}

export const isHttpUrl = (v: string): boolean => /^https:\/\/\S+$/i.test(v.trim()) && v.trim().length <= 500;

/** `<input type="datetime-local">` value → ISO string (UTC) for the API. */
export function localToIso(value: string): string | null {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? value
    : d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true });
}

export const formatSubmissionProgress = (a: Pick<TeacherAssignment, "submitted_count" | "total_students">): string =>
  `${n(a.submitted_count)} / ${n(a.total_students)} submitted`;

export const formatGradedProgress = (a: Pick<TeacherAssignment, "graded_count" | "submitted_count">): string =>
  `${n(a.graded_count)} / ${n(a.submitted_count)} graded`;
