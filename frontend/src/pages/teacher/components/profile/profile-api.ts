/** Teacher Profile — query keys and API calls (profile, password, leave). */
import { api } from "@/api/axios";
import type { LeaveApplyBody, LeaveBalance, LeaveRequest, LeaveSlot, LeaveType, ProfilePatch, TeacherProfileData } from "./profile-types";

const root = (iid: number) => `/institutions/${iid}/teacher`;
const staff = (iid: number) => `/institutions/${iid}/staff`;
export const keys = {
  profile: (iid: number) => ["teacher-profile", iid] as const,
  types: (iid: number) => ["teacher-leave-types", iid] as const,
  balances: (iid: number) => ["teacher-leave-balances", iid] as const,
  leave: (iid: number) => ["teacher-leave", iid] as const,
  slots: (iid: number, from: string, to: string) => ["teacher-leave-slots", iid, from, to] as const,
};
const list = <T>(data: unknown): T[] => (Array.isArray(data) ? (data as T[]) : []);

export const fetchProfile = async (iid: number) => (await api.get<TeacherProfileData>(`${root(iid)}/profile`)).data;
export const patchProfile = async (iid: number, body: ProfilePatch) => (await api.patch<TeacherProfileData>(`${root(iid)}/profile`, body)).data;
export const changePassword = async (current: string, next: string) =>
  api.post("/auth/change-password", { current_password: current, new_password: next });

export const fetchLeaveTypes = async (iid: number) => list<LeaveType>((await api.get<{ types?: LeaveType[] }>(`${staff(iid)}/leave/types`)).data?.types);
export const fetchBalances = async (iid: number) => list<LeaveBalance>((await api.get<{ balances?: LeaveBalance[] }>(`${staff(iid)}/leave/balances`)).data?.balances);
export const fetchLeave = async (iid: number) => list<LeaveRequest>((await api.get(`${staff(iid)}/leave`)).data);
export const cancelLeave = async (iid: number, id: number) => (await api.post<LeaveRequest>(`${staff(iid)}/leave/${id}/cancel`)).data;
export const fetchSlots = async (iid: number, from: string, to: string) =>
  list<LeaveSlot>((await api.get(`${root(iid)}/leave/slots`, { params: { starts_on: from, ends_on: to } })).data);
export const applyLeave = async (iid: number, body: LeaveApplyBody) => (await api.post(`${root(iid)}/leave`, body)).data;
