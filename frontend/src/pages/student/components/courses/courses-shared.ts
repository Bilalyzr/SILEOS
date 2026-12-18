import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/axios";
import { studentRoot } from "../academics/student-ui";

export interface EnrolledCourse {
  id: number;
  course_id: number;
  course_code: string | null;
  title: string | null;
  credits: number | null;
  faculty_name: string | null;
  syllabus_total_units: number | null;
  syllabus_completed_units: number | null;
  syllabus_pct: number | null;
  enrollment_date: string | null;
  status: string;
}

export const safeNum = (v: number | null | undefined) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export function useEnrolledCourses(institutionId: number) {
  return useQuery({
    queryKey: ["student-courses", institutionId],
    queryFn: () => api.get<EnrolledCourse[]>(`${studentRoot(institutionId)}/courses`).then((r) => r.data),
  });
}

/** Course from GET /learning-courses (the campus's real course builder). completed/lessons are the caller's own progress. */
export interface LearningCourse {
  id: number;
  title: string;
  summary: string | null;
  batch_id: number | null;
  published: boolean;
  lessons: number;
  completed: number;
}

export interface Lesson {
  id: number;
  title: string;
  body: string | null;
  resource_id: number | null;
  completed: boolean;
}

export interface LearningCourseDetail extends LearningCourse {
  content: Lesson[];
}

/** Completion percentage for a course; 0 when it has no lessons yet. */
export const completionPct = (c: Pick<LearningCourse, "lessons" | "completed">) =>
  c.lessons > 0 ? Math.min(100, Math.round((safeNum(c.completed) / c.lessons) * 100)) : 0;

export function useLearningCourses(institutionId: number) {
  return useQuery({
    queryKey: ["student-learning-courses", institutionId],
    queryFn: () => api.get<LearningCourse[]>(`/institutions/${institutionId}/learning-courses`).then((r) => (Array.isArray(r.data) ? r.data : [])),
  });
}

export function useLearningCourse(institutionId: number, courseId: number | null) {
  return useQuery({
    queryKey: ["student-learning-course", institutionId, courseId],
    enabled: courseId !== null,
    queryFn: () => api.get<LearningCourseDetail>(`/institutions/${institutionId}/learning-courses/${courseId}`).then((r) => r.data),
  });
}

/** Downloads a campus resource through the authenticated API and hands it to the browser as a file. */
export async function downloadResource(institutionId: number, resourceId: number, filename: string): Promise<void> {
  const { data } = await api.get<Blob>(`/institutions/${institutionId}/resources/${resourceId}/download`, { responseType: "blob" });
  const url = URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
