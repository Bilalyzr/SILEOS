/** Parent portal client: /api/v1/parent. The server takes the parent from the session, so none is ever sent. */
import { api } from "./axios";
import type {
  ClassNotice, FeeSummary, GatePass, ParentChild, ParentContact, ParentDashboardData, ParentNotice, ParentPrefs, ParentThread, PickupPerson, PtmSlot,
  RecipientRole, AttendanceView, ChildAssignment, ChildExam, EnrolledCourse, ExamReadiness, LeaveBody, LeaveEntry, Mentoring,
  GuardianProfile, ParentPeriod, TermResult, TimetableSlot, ChildFees, FeeStatement, GatewayResult, HostelView, OnlineCheckoutStart, RideRequest, TransportView,
} from "@/types/parent";

const ROOT = "/parent";
const data = <T>(request: Promise<{ data: T }>) => request.then((r) => r.data);
const child = (studentId: number) => `${ROOT}/students/${studentId}`;
const at = (institutionId?: number) => ({ params: institutionId ? { institutionId } : {} });
const read = <T>(path: string) => (studentId: number, institutionId?: number) => data(api.get<T>(`${child(studentId)}/${path}`, at(institutionId)));

export const parentService = {
  children: () => data(api.get<ParentChild[]>(`${ROOT}/children`)),
  dashboard: (studentId?: number, institutionId?: number, period?: ParentPeriod) =>
    data(api.get<ParentDashboardData>(`${ROOT}/dashboard`, { params: { studentId, institutionId, period } })),
  feeSummary: () => data(api.get<FeeSummary>(`${ROOT}/fees/summary`)),

  attendance: read<AttendanceView>("attendance"),
  timetable: read<TimetableSlot[]>("timetable"),
  assignments: read<ChildAssignment[]>("assignments"),
  courses: read<EnrolledCourse[]>("courses"),
  leaves: read<LeaveEntry[]>("leaves"),
  applyLeave: (studentId: number, institutionId: number, body: LeaveBody) =>
    data(api.post<LeaveEntry>(`${child(studentId)}/leaves`, body, at(institutionId))),
  uploadLeaveProof: (studentId: number, institutionId: number, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return data(api.post<{ proof: string }>(`${child(studentId)}/leaves/proof`, form, at(institutionId)));
  },
  leaveProof: (studentId: number, institutionId: number, name: string) =>
    data(api.get<Blob>(`${child(studentId)}/leaves/proof/${name}`, { ...at(institutionId), responseType: "blob" })),
  classNotices: read<ClassNotice[]>("class-notices"),
  exams: read<ChildExam[]>("exams"),
  results: read<TermResult[]>("results"),
  examReadiness: read<ExamReadiness>("exam-readiness"),
  mentoring: read<Mentoring>("mentoring"),
  fees: read<ChildFees>("fees"),
  feeStatement: read<FeeStatement>("fee-statement"),
  hostel: read<HostelView>("hostel"),
  transport: read<TransportView>("transport"),
  rideRequests: read<RideRequest[]>("transport/requests"),
  createRideRequest: (studentId: number, institutionId: number, body: Pick<RideRequest, "request_type" | "note">) =>
    data(api.post<RideRequest>(`${child(studentId)}/transport/requests`, body, at(institutionId))),
  verifyOrder: (studentId: number, institutionId: number, orderId: number, result: GatewayResult) =>
    data(api.post<{ id: number }>(`${child(studentId)}/fee-orders/${orderId}/verify`, result, at(institutionId))),
  reconcileOrder: (studentId: number, institutionId: number, orderId: number) =>
    data(api.post<{ status: string }>(`${child(studentId)}/fee-orders/${orderId}/reconcile`, {}, at(institutionId))),
  notices: read<ParentNotice[]>("notices"),
  gatePasses: read<GatePass[]>("gate-passes"),
  pickupPersons: read<PickupPerson[]>("pickup-persons"),
  ptmSlots: read<PtmSlot[]>("ptm-slots"),
  contacts: read<ParentContact[]>("contacts"),
  hallTicket: (studentId: number, examId: number) => data(api.get<Record<string, unknown>>(`${child(studentId)}/exams/${examId}/hall-ticket`)),

  consent: (studentId: number, passId: number, decision: "VERIFIED" | "DECLINED", reason = "", institutionId?: number) =>
    data(api.post<GatePass>(`${child(studentId)}/gate-passes/${passId}/consent`, { decision, reason }, at(institutionId))),
  checkout: (studentId: number, assignmentId: number, body: { installment_id?: number; amount?: number }, institutionId?: number) =>
    data(api.post<OnlineCheckoutStart>(`${child(studentId)}/fees/${assignmentId}/checkout`, body, at(institutionId))),
  receipt: (studentId: number, receiptId: number, institutionId?: number) =>
    data(api.get<Record<string, unknown>>(`${child(studentId)}/receipts/${receiptId}`, at(institutionId))),
  acknowledgeNotice: (studentId: number, noticeId: number, institutionId?: number) =>
    data(api.post<{ notice_id: number }>(`${child(studentId)}/notices/${noticeId}/acknowledge`, {}, at(institutionId))),
  addPickupPerson: (studentId: number, body: Omit<PickupPerson, "id" | "status">, institutionId?: number) =>
    data(api.post<PickupPerson>(`${child(studentId)}/pickup-persons`, body, at(institutionId))),
  removePickupPerson: (studentId: number, personId: number, institutionId?: number) =>
    data(api.delete<PickupPerson>(`${child(studentId)}/pickup-persons/${personId}`, at(institutionId))),

  bookPtm: (studentId: number, slotId: number, agenda = "", institutionId?: number) =>
    data(api.post<PtmSlot>(`${child(studentId)}/ptm-slots/${slotId}/book`, { agenda }, at(institutionId))),
  ptmBookings: () => data(api.get<PtmSlot[]>(`${ROOT}/ptm-bookings`)),
  cancelPtm: (slotId: number) => data(api.delete<PtmSlot>(`${ROOT}/ptm-bookings/${slotId}`)),

  threads: () => data(api.get<ParentThread[]>(`${ROOT}/threads`)),
  thread: (threadId: number) => data(api.get<ParentThread>(`${ROOT}/threads/${threadId}`)),
  startThread: (studentId: number, body: { recipient_user_id: number; recipient_role: RecipientRole; subject: string; body: string }, institutionId?: number) =>
    data(api.post<ParentThread>(`${child(studentId)}/threads`, body, at(institutionId))),
  reply: (threadId: number, body: string) => data(api.post<ParentThread>(`${ROOT}/threads/${threadId}/messages`, { body })),
  resolveThread: (threadId: number) => data(api.post<ParentThread>(`${ROOT}/threads/${threadId}/resolve`)),

  noticeFile: (studentId: number, institutionId: number, noticeId: number) =>
    data(api.get<Blob>(`${child(studentId)}/notices/${noticeId}/attachment`, { ...at(institutionId), responseType: "blob" })),
  profile: () => data(api.get<GuardianProfile>(`${ROOT}/profile`)),
  saveProfile: (body: Omit<GuardianProfile, "email">) => data(api.put<GuardianProfile>(`${ROOT}/profile`, body)),

  preferences: () => data(api.get<ParentPrefs>(`${ROOT}/preferences`)),
  savePreferences: (body: ParentPrefs) => data(api.put<ParentPrefs>(`${ROOT}/preferences`, body)),
};
