/** Academics and exam desk client (Phase A3). Owner/admin only. */
import { api } from "./axios";
import type { ExamCycle, MasterSlot } from "@/types/campus-admin";
import type {
  AttendanceMonitor, CalendarData, CalendarEntry, CondonationRow, Course, FinalizeResult, ExamPaper, Moderation, PublishPreview,
  PublishTimetableResult, ReevalRow, SheetDetail, SlotCheck, SyllabusRow, TeacherFree, Term,
} from "@/types/campus-academics";

const base = (id: number) => `/institutions/${id}/admin`;
const get = <T>(id: number, path: string, params?: object) => api.get<T>(`${base(id)}${path}`, { params }).then((r) => r.data);
const post = <T>(id: number, path: string, body?: object, params?: object) => api.post<T>(`${base(id)}${path}`, body ?? {}, { params }).then((r) => r.data);
const put = <T>(id: number, path: string, body: object) => api.put<T>(`${base(id)}${path}`, body).then((r) => r.data);
const del = <T>(id: number, path: string) => api.delete<T>(`${base(id)}${path}`).then((r) => r.data);

export const campusAcademics = {
  // timetable
  slots: (id: number, filter: { batch_id?: number; teacher_member_id?: number; room_no?: string }) => get<MasterSlot[]>(id, "/timetable", filter),
  rooms: (id: number) => get<string[]>(id, "/timetable/rooms"),
  checkSlot: (id: number, body: object, excludeId?: number) => post<SlotCheck>(id, "/timetable/check", body, excludeId ? { exclude_id: excludeId } : undefined),
  saveSlot: (id: number, body: object, slotId?: number) => (slotId ? put<MasterSlot>(id, `/timetable/${slotId}`, body) : post<MasterSlot>(id, "/timetable", body)),
  deleteSlot: (id: number, slotId: number) => del<{ deleted: number }>(id, `/timetable/${slotId}`),
  publishTimetable: (id: number, starts_on: string, ends_on: string) => post<PublishTimetableResult>(id, "/timetable/publish", { starts_on, ends_on }),
  // catalog and syllabus
  courses: (id: number) => get<Course[]>(id, "/catalog"),
  saveCourse: (id: number, body: object, courseId?: number) => (courseId ? put<Course>(id, `/catalog/${courseId}`, body) : post<Course>(id, "/catalog", body)),
  syllabus: (id: number) => get<SyllabusRow[]>(id, "/syllabus-progress"),
  // attendance and condonation
  attendance: (id: number, filter: { batch_id?: number; department_id?: number }) => get<AttendanceMonitor>(id, "/attendance-monitor", filter),
  condonations: (id: number) => get<CondonationRow[]>(id, "/condonation-history"),
  grantCondonation: (id: number, body: object) => post<CondonationRow>(id, "/condonations", body),
  revokeCondonation: (id: number, condonationId: number) => post<CondonationRow>(id, `/condonations/${condonationId}/revoke`),
  // calendar
  calendar: (id: number) => get<CalendarData>(id, "/calendar"),
  addEntry: (id: number, body: object) => post<CalendarEntry>(id, "/calendar", body),
  deleteEntry: (id: number, entryId: number) => del<{ deleted: number }>(id, `/calendar/${entryId}`),
  saveTerm: (id: number, body: object, termId?: number) => (termId ? put<Term>(id, `/terms/${termId}`, body) : post<Term>(id, "/terms", body)),
  // exams
  cycles: (id: number) => get<ExamCycle[]>(id, "/exam-cycles"),
  saveCycle: (id: number, body: object, cycleId?: number) => (cycleId ? put<ExamCycle>(id, `/exam-cycles/${cycleId}`, body) : post<ExamCycle>(id, "/exam-cycles", body)),
  schedule: (id: number, cycleId: number) => get<ExamPaper[]>(id, `/exam-cycles/${cycleId}/schedule`),
  addPaper: (id: number, body: object) => post<ExamPaper>(id, "/exam-papers", body),
  deletePaper: (id: number, paperId: number) => del<{ deleted: number }>(id, `/exam-papers/${paperId}`),
  freeTeachers: (id: number, paperId: number) => get<TeacherFree[]>(id, `/exam-papers/${paperId}/teachers`),
  assign: (id: number, paperId: number, memberId: number) => post<{ id: number }>(id, `/exam-papers/${paperId}/invigilators`, { member_id: memberId }),
  unassign: (id: number, invigilationId: number) => del<{ deleted: number }>(id, `/invigilators/${invigilationId}`),
  moderation: (id: number, cycleId: number) => get<Moderation>(id, `/exam-cycles/${cycleId}/moderation`),
  sheet: (id: number, paperId: number) => get<SheetDetail>(id, `/marks-sheets/${paperId}`),
  approveSheet: (id: number, paperId: number) => post<SheetDetail>(id, `/marks-sheets/${paperId}/approve`),
  unlockSheet: (id: number, paperId: number, reason: string) => post<{ paper_id: number; locked: boolean }>(id, `/marks-sheets/${paperId}/unlock`, { reason }),
  publishPreview: (id: number, cycleId: number) => get<PublishPreview>(id, `/exam-cycles/${cycleId}/publish-preview`),
  publish: (id: number, cycleId: number) => post<{ results_published: number }>(id, `/exam-cycles/${cycleId}/publish`),
  reevals: (id: number) => get<ReevalRow[]>(id, "/reevaluations"),
  finalizeReeval: (id: number, reevalId: number, body: { reject?: boolean; remark?: string }) => post<FinalizeResult>(id, `/reevaluations/${reevalId}/finalize`, body),
  // shared lookups
  batches: (id: number) => get<import("@/types/campus-admin").AdminBatch[]>(id, "/batches"),
  staff: (id: number) => get<import("@/types/campus-admin").StaffRow[]>(id, "/staff"),
  departments: (id: number) => get<import("@/types/campus-admin").Department[]>(id, "/departments"),
  students: (id: number) => get<import("@/types/campus-admin").DirectoryStudent[]>(id, "/students"),
};
