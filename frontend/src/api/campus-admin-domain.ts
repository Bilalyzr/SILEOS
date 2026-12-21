/** Campus admin API client (Phase A1). Owner/admin only; plan-usage, role-matrix and system-audit are Superadmin only. */
import { api } from "./axios";
import type {
  AcademicYear, AdminBatch, AdminDashboard, ApprovalInbox, ApprovalKind, ApplicationStage, AdmissionApplication,
  EnrollResult, ExamCycle, GradingBand, MasterSlot,
} from "@/types/campus-admin";

const base = (id: number) => `/institutions/${id}/admin`;
const get = <T>(id: number, path: string, params?: object) => api.get<T>(`${base(id)}${path}`, { params }).then((r) => r.data);
const post = <T>(id: number, path: string, body?: object) => api.post<T>(`${base(id)}${path}`, body ?? {}).then((r) => r.data);
const put = <T>(id: number, path: string, body: object) => api.put<T>(`${base(id)}${path}`, body).then((r) => r.data);

export const campusAdmin = {
  dashboard: (id: number, days = 30) => get<AdminDashboard>(id, "/dashboard", { days }),
  approvals: (id: number, kind?: ApprovalKind) => get<ApprovalInbox>(id, "/approvals", kind ? { kind } : undefined),
  decide: (id: number, kind: ApprovalKind, itemId: number, approve: boolean, note = "") =>
    post<{ kind: string; id: number; decision: string }>(id, `/approvals/${kind}/${itemId}/${approve ? "approve" : "reject"}`, { note }),
  academicYears: (id: number) => get<AcademicYear[]>(id, "/academic-years"),
  batches: (id: number) => get<AdminBatch[]>(id, "/batches"),
  applications: (id: number, stage?: ApplicationStage) => get<AdmissionApplication[]>(id, "/applications", stage ? { stage } : undefined),
  enroll: (id: number, applicationId: number, body: { batch_id: number; term_label?: string; admission_fee?: number; term_fee?: number }) =>
    post<EnrollResult>(id, `/applications/${applicationId}/enroll`, body),
  timetable: (id: number, batchId?: number) => get<MasterSlot[]>(id, "/timetable", batchId ? { batch_id: batchId } : undefined),
  saveSlot: (id: number, body: object, slotId?: number) => (slotId ? put<MasterSlot>(id, `/timetable/${slotId}`, body) : post<MasterSlot>(id, "/timetable", body)),
  examCycles: (id: number) => get<ExamCycle[]>(id, "/exam-cycles"),
  gradingScale: (id: number) => get<GradingBand[]>(id, "/grading-scale"),
  unlockSheet: (id: number, paperId: number, reason: string) => post<{ paper_id: number; locked: boolean }>(id, `/marks-sheets/${paperId}/unlock`, { reason }),
  publishCycle: (id: number, cycleId: number) => post<{ cycle: ExamCycle; results_published: number }>(id, `/exam-cycles/${cycleId}/publish`),
  // Superadmin only (the admin role gets 403)
  planUsage: (id: number) => get<Record<string, unknown>>(id, "/plan-usage"),
  roleMatrix: (id: number) => get<{ audiences: Record<string, string[]>; editable: boolean }>(id, "/role-matrix"),
  systemAudit: (id: number) => get<Record<string, unknown>[]>(id, "/system-audit"),
};
