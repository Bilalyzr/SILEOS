/** Approvals hub, resources, notices, settings and profile client (Phase A4). Owner/admin only. */
import { api } from "./axios";
import type { AdminDashboard, DashboardPeriod, GradingBand } from "@/types/campus-admin";
import type {
  AdminProfile, ApprovalDetail, Book, CampusSettings, InstitutionProfile, LibraryTxn, Notice, Oversight, Policies, Room, RoomBooking, ViewAsAccount, ViewAsSession,
} from "@/types/campus-ops";

const base = (id: number) => `/institutions/${id}/admin`;
const get = <T>(id: number, path: string, params?: object) => api.get<T>(`${base(id)}${path}`, { params }).then((r) => r.data);
const post = <T>(id: number, path: string, body?: object, params?: object) => api.post<T>(`${base(id)}${path}`, body ?? {}, { params }).then((r) => r.data);
const put = <T>(id: number, path: string, body: object) => api.put<T>(`${base(id)}${path}`, body).then((r) => r.data);
const patch = <T>(id: number, path: string, body: object) => api.patch<T>(`${base(id)}${path}`, body).then((r) => r.data);
const del = <T>(id: number, path: string) => api.delete<T>(`${base(id)}${path}`).then((r) => r.data);

export const campusOps = {
  viewAsAccounts: (id: number, role = "", q = "") => get<ViewAsAccount[]>(id, "/view-as/accounts", { role, q }),
  viewAsSessions: (id: number) => get<ViewAsSession[]>(id, "/view-as/sessions"),
  executive: (id: number, period: DashboardPeriod) => get<AdminDashboard>(id, "/dashboard", { period }),
  approvalDetail: (id: number, kind: string, itemId: number) => get<ApprovalDetail>(id, `/approvals/${kind}/${itemId}`),
  oversight: (id: number) => get<Oversight>(id, "/oversight"),
  rooms: (id: number) => get<Room[]>(id, "/rooms"),
  saveRoom: (id: number, body: object, roomId?: number) => (roomId ? put<Room>(id, `/rooms/${roomId}`, body) : post<Room>(id, "/rooms", body)),
  bookings: (id: number, status?: string) => get<RoomBooking[]>(id, "/room-bookings", status ? { status } : undefined),
  books: (id: number) => get<Book[]>(id, "/library/books"),
  saveBook: (id: number, body: object, bookId?: number) => (bookId ? put<Book>(id, `/library/books/${bookId}`, body) : post<Book>(id, "/library/books", body)),
  deleteBook: (id: number, bookId: number) => del<{ deleted: number }>(id, `/library/books/${bookId}`),
  loans: (id: number, status?: string) => get<LibraryTxn[]>(id, "/library/transactions", status ? { status } : undefined),
  issue: (id: number, body: { book_id: number; borrower_member_id: number; days: number }) => post<LibraryTxn>(id, "/library/issue", body),
  returnBook: (id: number, txnId: number) => post<LibraryTxn>(id, `/library/transactions/${txnId}/return`),
  notices: (id: number) => get<Notice[]>(id, "/notices"),
  publishNotice: (id: number, body: object) => post<Notice>(id, "/notices", body),
  pinNotice: (id: number, noticeId: number, pinned: boolean) => post<Notice>(id, `/notices/${noticeId}/pin`, {}, { pinned }),
  unpublishNotice: (id: number, noticeId: number) => post<Notice>(id, `/notices/${noticeId}/unpublish`),
  settings: (id: number) => get<CampusSettings>(id, "/settings"),
  saveInstitution: (id: number, body: object) => put<InstitutionProfile>(id, "/settings/institution", body),
  savePolicies: (id: number, body: object) => put<Policies>(id, "/settings/policies", body),
  grading: (id: number) => get<GradingBand[]>(id, "/grading-scale"),
  saveGrading: (id: number, rules: object[]) => put<GradingBand[]>(id, "/grading-scale", { rules }),
  profile: (id: number) => get<AdminProfile>(id, "/profile"),
  saveProfile: (id: number, body: object) => patch<AdminProfile>(id, "/profile", body),
  staff: (id: number) => get<import("@/types/campus-admin").StaffRow[]>(id, "/staff"),
  students: (id: number) => get<import("@/types/campus-admin").DirectoryStudent[]>(id, "/students"),
  batches: (id: number) => get<import("@/types/campus-admin").AdminBatch[]>(id, "/batches"),
};
