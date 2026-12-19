/** Teacher Exams — query keys and API calls (scoped by the backend to the teacher's own papers). */
import { api } from "@/api/axios";
import type { ExamPaper, InvigilationDuty, MarkSheet, Reevaluation, ReviewBody, SheetEntry } from "./exams-types";

const root = (iid: number) => `/institutions/${iid}/teacher`;
export const keys = {
  papers: (iid: number) => ["teacher-exam-papers", iid] as const,
  upcoming: (iid: number) => ["teacher-exam-upcoming", iid] as const,
  sheet: (iid: number, paperId: number) => ["teacher-exam-sheet", iid, paperId] as const,
  invigilation: (iid: number) => ["teacher-invigilation", iid] as const,
  reevals: (iid: number) => ["teacher-reevaluations", iid] as const,
};

const list = <T>(data: unknown): T[] => (Array.isArray(data) ? (data as T[]) : []);

export const fetchPapers = async (iid: number) => list<ExamPaper>((await api.get(`${root(iid)}/exam-papers`)).data);
export const fetchUpcoming = async (iid: number) => list<ExamPaper>((await api.get(`${root(iid)}/exam-papers`, { params: { upcoming: true } })).data);
export const fetchSheet = async (iid: number, paperId: number) => (await api.get<MarkSheet>(`${root(iid)}/exam-papers/${paperId}/sheet`)).data;
export const saveSheet = async (iid: number, paperId: number, entries: SheetEntry[], submit: boolean) =>
  (await api.put<MarkSheet>(`${root(iid)}/exam-papers/${paperId}/sheet`, { entries, submit })).data;
export const fetchInvigilation = async (iid: number) => list<InvigilationDuty>((await api.get(`${root(iid)}/invigilation`)).data);
export const fetchReevals = async (iid: number) => list<Reevaluation>((await api.get(`${root(iid)}/reevaluations`)).data);
export const reviewReeval = async (iid: number, id: number, body: ReviewBody) =>
  (await api.post<Reevaluation>(`${root(iid)}/reevaluations/${id}/review`, body)).data;
