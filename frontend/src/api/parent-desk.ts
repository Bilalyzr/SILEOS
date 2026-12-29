/** Campus side of the parent portal: replies to parents, meeting slots and guardian permissions. */
import { api } from "./axios";
import type { ParentThread, PickupPerson, PtmSlot } from "@/types/parent";

export interface DeskThread extends ParentThread {
  parent_name: string;
}

export interface GuardianFlags {
  relation: "FATHER" | "MOTHER" | "GUARDIAN";
  is_primary_contact: boolean;
  can_approve_gate_pass: boolean;
  can_pay_fees: boolean;
}

export interface GuardianLink extends GuardianFlags {
  parent_member_id: number;
  student_member_id: number;
  parent_name: string;
  student_name: string;
  parent_email: string;
  parent_phone: string;
  pickup_persons: PickupPerson[];
}

export interface NewSlot {
  teacher_user_id: number;
  course_or_role: string;
  date: string;
  start_time: string;
  end_time: string;
  mode: "IN_PERSON" | "ONLINE";
  room_or_link: string;
}

const data = <T>(request: Promise<{ data: T }>) => request.then((r) => r.data);
const at = (iid: number) => `/institutions/${iid}`;

export const parentDeskService = {
  threads: (iid: number) => data(api.get<DeskThread[]>(`${at(iid)}/parent-threads`)),
  thread: (iid: number, id: number) => data(api.get<DeskThread>(`${at(iid)}/parent-threads/${id}`)),
  reply: (iid: number, id: number, body: string) => data(api.post<DeskThread>(`${at(iid)}/parent-threads/${id}/messages`, { body })),
  teachers: (iid: number) => data(api.get<{ user_id: number; name: string }[]>(`${at(iid)}/ptm-teachers`)),
  slots: (iid: number) => data(api.get<PtmSlot[]>(`${at(iid)}/ptm-slots`)),
  createSlot: (iid: number, { date, ...body }: NewSlot) => data(api.post<PtmSlot>(`${at(iid)}/ptm-slots`, { ...body, day: date })),
  closeSlot: (iid: number, id: number, status: "COMPLETED" | "CANCELLED", summary_notes = "") =>
    data(api.patch<PtmSlot>(`${at(iid)}/ptm-slots/${id}`, { status, summary_notes })),
  links: (iid: number) => data(api.get<GuardianLink[]>(`${at(iid)}/parent-links`)),
  saveLink: (iid: number, link: GuardianLink) =>
    data(
      api.put<GuardianFlags>(`${at(iid)}/parent-links/${link.parent_member_id}/${link.student_member_id}`, {
        relation: link.relation,
        is_primary_contact: link.is_primary_contact,
        can_approve_gate_pass: link.can_approve_gate_pass,
        can_pay_fees: link.can_pay_fees,
      }),
    ),
};
