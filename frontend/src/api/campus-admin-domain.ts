/** Campus admin API client (Phase A1). Owner/admin only; plan-usage, role-matrix and system-audit are Superadmin only. */
import { api } from "./axios";
import type {
  AlumniRow, ProgramRow, DeskApplication, DirectoryStudent, HandoverRow, ImportResult, LeaveRow, PromotionResult, RequestStatus, SeatQuota,
  ServiceRequest, StaffRow, StudentDetail, StudentProfile, WorkloadRow, Department,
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
  departments: (id: number) => get<Department[]>(id, "/departments"),
  saveDepartment: (id: number, body: object, deptId?: number) => (deptId ? put<Department>(id, `/departments/${deptId}`, body) : post<Department>(id, "/departments", body)),
  saveYear: (id: number, body: object, yearId?: number) => (yearId ? put<AcademicYear>(id, `/academic-years/${yearId}`, body) : post<AcademicYear>(id, "/academic-years", body)),
  saveBatch: (id: number, body: object, batchId?: number) => (batchId ? put<AdminBatch>(id, `/batches/${batchId}`, body) : post<AdminBatch>(id, "/batches", body)),
  staff: (id: number) => get<StaffRow[]>(id, "/staff"),
  staffRoles: (id: number) => get<string[]>(id, "/staff-roles"),
  addStaff: (id: number, body: object) => post<StaffRow & { temporary_password: string }>(id, "/staff", body),
  saveStaffProfile: (id: number, memberId: number, body: object) => put<StaffRow>(id, `/staff/${memberId}`, body),
  workload: (id: number) => get<WorkloadRow[]>(id, "/workload"),
  allocate: (id: number, memberId: number, body: object) => put<WorkloadRow>(id, `/workload/${memberId}`, body),
  courses: (id: number) => get<{ id: number; title: string; batch_id: number | null; published: boolean }[]>(id, "/courses"),
  leaves: (id: number, status?: string) => get<LeaveRow[]>(id, "/leaves", status ? { status } : undefined),
  // admissions desk
  application: (id: number, appId: number) => get<DeskApplication>(id, `/applications/${appId}`),
  setScore: (id: number, appId: number, score: number) => put<DeskApplication>(id, `/applications/${appId}/score`, { score }),
  setOfferFee: (id: number, appId: number, amount: number) => put<DeskApplication>(id, `/applications/${appId}/offer-fee`, { amount }),
  checkDocument: (id: number, appId: number, docId: number, status: string, reason = "") => put<DeskApplication>(id, `/applications/${appId}/documents/${docId}`, { status, reason }),
  advance: (id: number, appId: number, action: string, reason = "") => post<DeskApplication>(id, `/applications/${appId}/advance`, { action, reason }),
  seatQuotas: (id: number) => get<SeatQuota[]>(id, "/seat-quotas"),
  enrollments: (id: number) => get<HandoverRow[]>(id, "/enrollments"),
  // people
  students: (id: number) => get<DirectoryStudent[]>(id, "/students"),
  student: (id: number, memberId: number) => get<StudentDetail>(id, `/students/${memberId}`),
  saveStudentProfile: (id: number, memberId: number, body: StudentProfile) => put<StudentDetail>(id, `/students/${memberId}/profile`, body),
  importStudents: (id: number, rows: object[], dryRun: boolean) => post<ImportResult>(id, "/students/import", { rows, dry_run: dryRun }),
  requests: (id: number, requestType?: string) => get<ServiceRequest[]>(id, "/service-requests", requestType ? { request_type: requestType } : undefined),
  moveRequest: (id: number, requestId: number, to: Exclude<RequestStatus, "SUBMITTED">, remark = "") => post<ServiceRequest>(id, `/service-requests/${requestId}/move`, { to, remark }),
  certificatePdf: (id: number, requestId: number) => api.get<Blob>(`${base(id)}/service-requests/${requestId}/certificate.pdf`, { responseType: "blob" }).then((r) => r.data),
  promote: (id: number, body: object) => post<PromotionResult>(id, "/promotions", body),
  alumni: (id: number) => get<AlumniRow[]>(id, "/alumni"),
  // admissions programs, intakes and new applications (the Admissions module's own endpoints)
  programs: (id: number) => api.get<ProgramRow[]>(`/institutions/${id}/admissions/programs`).then((r) => r.data),
  saveProgram: (id: number, body: object, programId?: number) => (programId ? api.patch<ProgramRow>(`/institutions/${id}/admissions/programs/${programId}`, body) : api.post<ProgramRow>(`/institutions/${id}/admissions/programs`, body)).then((r) => r.data),
  intakes: (id: number) => api.get<{ id: number; program_id: number; name: string; academic_year: string; status: string }[]>(`/institutions/${id}/admissions/intakes`).then((r) => r.data),
  createApplication: (id: number, body: object) => api.post<{ id: number }>(`/institutions/${id}/admissions/applications`, body).then((r) => r.data),
  // Superadmin only (the admin role gets 403)
  planUsage: (id: number) => get<Record<string, unknown>>(id, "/plan-usage"),
  roleMatrix: (id: number) => get<{ audiences: Record<string, string[]>; editable: boolean }>(id, "/role-matrix"),
  systemAudit: (id: number) => get<Record<string, unknown>[]>(id, "/system-audit"),
};
