/** Parent portal client: /api/v1/parent. The server takes the parent from the session, so none is ever sent. */
import { api } from "./axios";
import type {
  FeeSummary, GatePass, ParentChild, ParentContact, ParentDashboardData, ParentNotice, ParentPrefs, ParentThread, PickupPerson, PtmSlot,
  RecipientRole, SubjectAttendance,
} from "@/types/parent";

const ROOT = "/parent";
const data = <T>(request: Promise<{ data: T }>) => request.then((r) => r.data);
const child = (studentId: number) => `${ROOT}/students/${studentId}`;
const at = (institutionId?: number) => ({ params: institutionId ? { institutionId } : {} });
const read = <T>(path: string) => (studentId: number, institutionId?: number) => data(api.get<T>(`${child(studentId)}/${path}`, at(institutionId)));

export const parentService = {
  children: () => data(api.get<ParentChild[]>(`${ROOT}/children`)),
  dashboard: (studentId?: number, institutionId?: number) =>
    data(api.get<ParentDashboardData>(`${ROOT}/dashboard`, { params: { studentId, institutionId } })),
  feeSummary: () => data(api.get<FeeSummary>(`${ROOT}/fees/summary`)),

  attendance: read<{ percent: number; recorded: boolean; subjects: SubjectAttendance[] }>("attendance"),
  timetable: read<Record<string, unknown>[]>("timetable"),
  assignments: read<Record<string, unknown>[]>("assignments"),
  exams: read<Record<string, unknown>[]>("exams"),
  results: read<Record<string, unknown>[]>("results"),
  fees: read<Record<string, unknown>>("fees"),
  hostel: read<Record<string, unknown>>("hostel"),
  transport: read<Record<string, unknown>>("transport"),
  notices: read<ParentNotice[]>("notices"),
  gatePasses: read<GatePass[]>("gate-passes"),
  pickupPersons: read<PickupPerson[]>("pickup-persons"),
  ptmSlots: read<PtmSlot[]>("ptm-slots"),
  contacts: read<ParentContact[]>("contacts"),
  hallTicket: (studentId: number, examId: number) => data(api.get<Record<string, unknown>>(`${child(studentId)}/exams/${examId}/hall-ticket`)),

  consent: (studentId: number, passId: number, decision: "VERIFIED" | "DECLINED", reason = "") =>
    data(api.post<GatePass>(`${child(studentId)}/gate-passes/${passId}/consent`, { decision, reason })),
  checkout: (studentId: number, assignmentId: number, body: { installment_id?: number; amount?: number }) =>
    data(api.post<Record<string, unknown>>(`${child(studentId)}/fees/${assignmentId}/checkout`, body)),
  receipt: (studentId: number, receiptId: number) => data(api.get<Record<string, unknown>>(`${child(studentId)}/receipts/${receiptId}`)),
  acknowledgeNotice: (studentId: number, noticeId: number) =>
    data(api.post<{ notice_id: number }>(`${child(studentId)}/notices/${noticeId}/acknowledge`)),
  addPickupPerson: (studentId: number, body: Omit<PickupPerson, "id" | "status">) =>
    data(api.post<PickupPerson>(`${child(studentId)}/pickup-persons`, body)),
  removePickupPerson: (studentId: number, personId: number) => data(api.delete<PickupPerson>(`${child(studentId)}/pickup-persons/${personId}`)),

  bookPtm: (studentId: number, slotId: number, agenda = "") => data(api.post<PtmSlot>(`${child(studentId)}/ptm-slots/${slotId}/book`, { agenda })),
  ptmBookings: () => data(api.get<PtmSlot[]>(`${ROOT}/ptm-bookings`)),
  cancelPtm: (slotId: number) => data(api.delete<PtmSlot>(`${ROOT}/ptm-bookings/${slotId}`)),

  threads: () => data(api.get<ParentThread[]>(`${ROOT}/threads`)),
  thread: (threadId: number) => data(api.get<ParentThread>(`${ROOT}/threads/${threadId}`)),
  startThread: (studentId: number, body: { recipient_user_id: number; recipient_role: RecipientRole; subject: string; body: string }) =>
    data(api.post<ParentThread>(`${child(studentId)}/threads`, body)),
  reply: (threadId: number, body: string) => data(api.post<ParentThread>(`${ROOT}/threads/${threadId}/messages`, { body })),
  resolveThread: (threadId: number) => data(api.post<ParentThread>(`${ROOT}/threads/${threadId}/resolve`)),

  preferences: () => data(api.get<ParentPrefs>(`${ROOT}/preferences`)),
  savePreferences: (body: ParentPrefs) => data(api.put<ParentPrefs>(`${ROOT}/preferences`, body)),
};
