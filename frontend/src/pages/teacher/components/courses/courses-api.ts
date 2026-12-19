/** Teacher Courses — query keys and API calls (all scoped by the backend to the teacher's own batches). */
import { api } from "@/api/axios";
import type { AssignedCourse, GradeResult, MaterialType, StudyMaterial, SubmissionsPayload, SyllabusUnit, TeacherAssignment } from "./courses-types";

export const teacherRoot = (iid: number) => `/institutions/${iid}/teacher`;
export const keys = {
  courses: (iid: number) => ["teacher-courses", iid] as const,
  units: (iid: number) => ["teacher-syllabus-units", iid] as const,
  materials: (iid: number) => ["teacher-materials", iid] as const,
  assignments: (iid: number) => ["teacher-assignments", iid] as const,
  submissions: (iid: number, id: number) => ["teacher-submissions", iid, id] as const,
};

const list = <T>(data: unknown): T[] => (Array.isArray(data) ? (data as T[]) : []);

export const fetchCourses = async (iid: number) => list<AssignedCourse>((await api.get(`${teacherRoot(iid)}/courses`)).data);
export const fetchUnits = async (iid: number) => list<SyllabusUnit>((await api.get(`${teacherRoot(iid)}/syllabus-units`)).data);
export const fetchMaterials = async (iid: number) => list<StudyMaterial>((await api.get(`${teacherRoot(iid)}/materials`)).data);
export const fetchAssignments = async (iid: number) => list<TeacherAssignment>((await api.get(`${teacherRoot(iid)}/assignments`)).data);
export const fetchSubmissions = async (iid: number, id: number) =>
  (await api.get<SubmissionsPayload>(`${teacherRoot(iid)}/assignments/${id}/submissions`)).data;

export const addUnit = async (iid: number, courseId: number, body: { title: string; topics: string[] }) =>
  (await api.post<SyllabusUnit>(`${teacherRoot(iid)}/courses/${courseId}/syllabus-units`, body)).data;
export const setUnitDone = async (iid: number, unitId: number, completed: boolean) =>
  (await api.post<SyllabusUnit>(`${teacherRoot(iid)}/syllabus-units/${unitId}/complete`, { completed })).data;
export const removeUnit = async (iid: number, unitId: number) => api.delete(`${teacherRoot(iid)}/syllabus-units/${unitId}`);

export interface MaterialBody {
  course_id: number;
  unit_id: number | null;
  title: string;
  material_type: MaterialType;
  file_url: string;
  publish_immediately: boolean;
}
export const publishMaterial = async (iid: number, body: MaterialBody) => (await api.post<StudyMaterial>(`${teacherRoot(iid)}/materials`, body)).data;
export const patchMaterial = async (iid: number, id: number, body: Partial<Omit<MaterialBody, "course_id" | "publish_immediately">> & { published?: boolean }) =>
  (await api.patch<StudyMaterial>(`${teacherRoot(iid)}/materials/${id}`, body)).data;
export const removeMaterial = async (iid: number, id: number) => api.delete(`${teacherRoot(iid)}/materials/${id}`);
export async function uploadMaterialFile(iid: number, file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  return (await api.post<{ file_url: string }>(`${teacherRoot(iid)}/materials/upload`, form)).data.file_url;
}

/** Opens a link, or an uploaded file through the authenticated API (never a public URL). */
export async function openMaterial(iid: number, fileUrl: string): Promise<void> {
  if (fileUrl.startsWith("https://")) {
    window.open(fileUrl, "_blank", "noopener,noreferrer");
    return;
  }
  const res = await api.get<Blob>(`/institutions/${iid}/course-materials/files/${fileUrl.replace(/^material:/, "")}`, { responseType: "blob" });
  const url = URL.createObjectURL(res.data);
  window.open(url, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export interface AssignmentBody {
  course_id: number;
  batch_id: number | null;
  title: string;
  instructions: string;
  due_at: string;
  max_marks: number;
  allow_late: boolean;
  save_as_draft: boolean;
}
export const createAssignment = async (iid: number, body: AssignmentBody) => (await api.post<TeacherAssignment>(`${teacherRoot(iid)}/assignments`, body)).data;
export const setAssignmentStatus = async (iid: number, id: number, status: "PUBLISHED" | "CLOSED") =>
  (await api.post<TeacherAssignment>(`${teacherRoot(iid)}/assignments/${id}/status`, { status })).data;
export const gradeSubmission = async (iid: number, id: number, studentId: number, body: { action: "grade" | "return"; marks_obtained?: number; feedback: string }) =>
  (await api.post<GradeResult>(`${teacherRoot(iid)}/assignments/${id}/submissions/${studentId}/grade`, body)).data;
