/** Teacher Progress — query keys and API calls. */
import { api } from "@/api/axios";
import { teacherRoot } from "../courses/courses-api";
import type { Intervention, InterventionBody, InterventionStatus, ProgressAnalytics } from "./progress-types";

export const progressKeys = {
  batches: (iid: number) => ["teacher-batches", iid] as const,
  analytics: (iid: number, batchId: number | null) => ["teacher-progress", iid, batchId] as const,
  interventions: (iid: number) => ["teacher-interventions", iid] as const,
};

export { fetchBatches } from "../batches/batches-api";

export const fetchAnalytics = async (iid: number, batchId: number | null) =>
  (await api.get<ProgressAnalytics>(`${teacherRoot(iid)}/progress/analytics`, { params: batchId ? { batch_id: batchId } : {} })).data;
export const fetchInterventions = async (iid: number) => {
  const data = (await api.get(`${teacherRoot(iid)}/interventions`)).data;
  return Array.isArray(data) ? (data as Intervention[]) : [];
};
export const createIntervention = async (iid: number, body: InterventionBody) => (await api.post<Intervention>(`${teacherRoot(iid)}/interventions`, body)).data;
export const setInterventionStatus = async (iid: number, id: number, status: InterventionStatus) =>
  (await api.patch<Intervention>(`${teacherRoot(iid)}/interventions/${id}`, { status })).data;
