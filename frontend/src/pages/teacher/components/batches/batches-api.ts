/** Teacher Batches — query keys and API calls (scoped by the backend to the teacher's own batches). */
import { api } from "@/api/axios";
import { fetchCourses, teacherRoot } from "../courses/courses-api";
import type { BatchNotice, NoticeBody, RosterStudent, StudentAcademic, TeacherBatch } from "./batches-types";

export { fetchCourses };
export const batchKeys = {
  batches: (iid: number) => ["teacher-batches", iid] as const,
  roster: (iid: number, batchId: number) => ["teacher-roster", iid, batchId] as const,
  student: (iid: number, id: number) => ["teacher-student-academic", iid, id] as const,
  notices: (iid: number) => ["teacher-notices", iid] as const,
};

const list = <T>(data: unknown): T[] => (Array.isArray(data) ? (data as T[]) : []);

export const fetchBatches = async (iid: number) => list<TeacherBatch>((await api.get(`${teacherRoot(iid)}/batches`)).data);
export const fetchRoster = async (iid: number, batchId: number) => list<RosterStudent>((await api.get(`${teacherRoot(iid)}/batches/${batchId}/students`)).data);
export const fetchStudent = async (iid: number, id: number) => (await api.get<StudentAcademic>(`${teacherRoot(iid)}/students/${id}/academic`)).data;
export const fetchNotices = async (iid: number) => list<BatchNotice>((await api.get(`${teacherRoot(iid)}/notices`)).data);
export const postNotice = async (iid: number, body: NoticeBody) => (await api.post<BatchNotice>(`${teacherRoot(iid)}/notices`, body)).data;

export async function uploadNoticeFile(iid: number, file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  return (await api.post<{ attachment: string }>(`${teacherRoot(iid)}/notices/upload`, form)).data.attachment;
}

/** Opens a notice attachment: https links directly, uploaded files through the authenticated API. */
export async function openNoticeAttachment(iid: number, attachment: string): Promise<void> {
  if (attachment.startsWith("https://")) {
    window.open(attachment, "_blank", "noopener,noreferrer");
    return;
  }
  const res = await api.get<Blob>(`/institutions/${iid}/notice-files/${attachment.replace(/^notice:/, "")}`, { responseType: "blob" });
  const url = URL.createObjectURL(res.data);
  window.open(url, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
