import { formatParam, type ReportFormat } from "./report-format";
import { api } from "./axios";

const root = (id: number) => `/institutions/${id}/hostel`;

export type RoomType = "single" | "double" | "triple" | "dormitory";
// "returned" is the pre-H1 close of an approved pass; "overdue" is derived by the server (still out past the return time).
export type PassStatus = "pending" | "approved" | "rejected" | "checked_out" | "checked_in" | "returned" | "overdue";
export type PassKind = "outpass" | "leave" | "day_outing" | "home_leave" | "medical" | "vacation";
export type BlockGender = "any" | "male" | "female" | "staff";
/** The server's label for a block's policy: coed, boys, girls or staff. */
export type GenderType = "COED" | "BOYS" | "GIRLS" | "STAFF";
export type MemberGender = "male" | "female" | "other";
export type BedStatus = "available" | "occupied" | "reserved" | "maintenance";
export type AllocationStatus = "active" | "transferred" | "vacated" | "ended";
export type AcType = "non_ac" | "ac";
export type IdProofType = "aadhaar" | "passport" | "driving_license" | "voter_id" | "college_id" | "other";

export interface HostelBed {
  id: number;
  room_id: number;
  bed_code: string;
  status: BedStatus;
  current_member_id: number | null;
  maintenance_complaint_id: number | null;
}

export interface HostelRoom {
  id: number;
  block_id: number;
  number: string;
  floor: string;
  room_type: RoomType;
  capacity: number;
  occupied: number;
  active: boolean;
  ac_type: AcType;
  fee_plan_id: number | null;
  amenities: string[];
  beds: HostelBed[];
}

export interface HostelBlock {
  id: number;
  name: string;
  warden_member_id: number | null;
  warden_name: string | null;
  gender: BlockGender;
  gender_type: GenderType;
  curfew_time: string | null;
  total_floors: number | null;
  fee_amount: number | null;
  currency: string;
  fee_plan_id: number | null;
  active: boolean;
  capacity: number;
  occupied: number;
  rooms: HostelRoom[];
}

export interface RoomInput {
  number: string;
  floor: string;
  room_type: RoomType;
  capacity: number;
  active: boolean;
  ac_type?: AcType;
  fee_plan_id?: number | null;
  amenities?: string[];
}

export interface BlockInput {
  name: string;
  warden_member_id: number | null;
  gender: BlockGender;
  curfew_time?: string | null;
  total_floors?: number | null;
  fee_amount: string | null;
  currency: string;
  rooms: RoomInput[];
}

export interface HostelAllocation {
  id: number;
  room_id: number;
  room_number: string | null;
  block_id: number | null;
  block_name: string | null;
  bed_id: number | null;
  bed_code: string | null;
  member_id: number;
  student_name: string | null;
  fee_assignment_id: number | null;
  security_deposit: number | null;
  handover_items: string[];
  status: AllocationStatus;
  checked_in_on: string;
  checked_out_on: string | null;
}

export interface HostelOccupancy {
  blocks: HostelBlock[];
  allocations: HostelAllocation[];
  capacity: number;
  occupied: number;
}

export interface HostelPass {
  id: number;
  member_id: number;
  student_name: string | null;
  kind: PassKind;
  reason: string;
  destination: string;
  leaves_at: string;
  returns_at: string;
  status: PassStatus;
  /** True while checked out past the return time (status is then "overdue"). */
  is_overdue: boolean;
  guardian_verified: boolean;
  guardian_verified_at: string | null;
  guardian_decision?: "" | "VERIFIED" | "DECLINED";
  guardian_decision_reason?: string;
  actual_out_at: string | null;
  actual_in_at: string | null;
  approved_by: number | null;
  decided_by: number | null;
  decided_at: string | null;
  decision_note: string;
  returned_at: string | null;
  created_at: string | null;
  /** True when the student was checked in after the expected return time. */
  returned_late: boolean;
}

export interface PassSlip extends HostelPass {
  institution_name: string;
  pass_code: string;
  /** data: URI of an SVG QR code that carries only the pass code. */
  qr: string;
  block_name: string;
  room_number: string;
  bed_code: string | null;
  guardian_name: string;
  guardian_phone: string;
}

export interface ManualPassInput {
  member_id: number;
  kind: PassKind;
  reason: string;
  destination?: string;
  leaves_at: string;
  returns_at: string;
}

export interface HostelVisitor {
  id: number;
  member_id: number;
  student_name: string | null;
  visitor_name: string;
  relation: string;
  phone: string;
  id_proof_type: IdProofType | "";
  checked_in_at: string;
  checked_out_at: string | null;
}

export interface HostelRoomDetails {
  block_name: string | null;
  floor: string;
  room_type: string;
  curfew_time: string | null;
  warden: { name: string | null; email: string } | null;
  /** Names only. */
  roommates: string[];
  fee_status: FeeStatus;
  fee_balance: number;
}

export interface HostelMe {
  resident: boolean;
  allocation: HostelAllocation | null;
  details: HostelRoomDetails | null;
  passes: HostelPass[];
}

export interface HostelDashboard {
  as_of: string;
  days: number;
  occupancy: { occupied: number; beds: number; pct: number | null; available: number; maintenance: number; reserved: number };
  roll_call: { present_pct: number | null; present: number; answerable: number; unexcused: number; sessions: number };
  outings: { out: number; overdue: number; pending: number };
  maintenance: { open: number; urgent: number };
  blocks: { name: string; occupied: number; available: number; maintenance: number; reserved: number }[];
  trend: { label: string; roll_call_pct: number | null; dinner_plates: number }[];
  pass_queue: (HostelPass & { queue: "overdue" | "pending" })[];
  pass_queue_total: number;
  tickets: Pick<HostelComplaint, "id" | "title" | "priority" | "status" | "sla_breached" | "sla_due_at" | "block_name" | "room_number" | "category">[];
  tickets_total: number;
}

// ------------------------------------------------------------ H1 domain types

export interface AllocateInput {
  bed_id?: number;
  /** Recorded on the student when the campus has none yet (needed for boys and girls blocks). */
  gender?: MemberGender;
  security_deposit?: string;
  handover_items?: string[];
}

export interface TransferInput {
  room_id?: number;
  bed_id?: number;
  reason?: string;
}

export interface HostelTransfer {
  id: number;
  member_id: number;
  student_name: string | null;
  from_allocation_id: number;
  to_allocation_id: number;
  /** "Block / Room / Bed"; "—" for a part that no longer exists. */
  from_label: string;
  to_label: string;
  from_bed_id: number | null;
  to_bed_id: number;
  reason: string;
  created_at: string | null;
}

export interface ClearanceInput {
  key_returned: boolean;
  room_inspected: boolean;
  damage_charges?: string;
  damage_settled?: boolean;
  note?: string;
}

/** The server computes dues from Finance; the client never sends them. */
export interface HostelClearance {
  allocation_id: number | null;
  key_returned: boolean;
  room_inspected: boolean;
  damage_charges: number;
  damage_settled: boolean;
  finance_dues_cleared: boolean;
  dues_balance: number;
  note: string;
  cleared_by: number | null;
  vacated_at: string | null;
  blockers: string[];
  ready: boolean;
}

/** A student with no current bed, for the allocation picker. gender is null until someone records it. */
export interface HostelCandidate {
  member_id: number;
  name: string;
  gender: MemberGender | null;
}

export type FeeStatus = "none" | "paid" | "due" | "overdue";

export interface Guardian {
  name: string;
  email: string;
  phone: string;
  /** True for an approved parent link: the campus's own verification. */
  verified: boolean;
}

export interface HostelResident {
  member_id: number;
  allocation_id: number;
  name: string | null;
  gender: MemberGender | null;
  block_id: number;
  block_name: string;
  floor: string;
  room_id: number;
  room_number: string;
  bed_id: number | null;
  bed_code: string | null;
  checked_in_on: string;
  diet_type: DietType | null;
  fee_status: FeeStatus;
  fee_balance: number;
  guardians: Guardian[];
}

export interface ArchivedAllocation extends HostelAllocation {
  clearance: {
    key_returned: boolean;
    room_inspected: boolean;
    damage_charges: number;
    damage_settled: boolean;
    dues_balance: number;
    note: string;
    vacated_at: string | null;
  } | null;
}

export type RollSession = "morning" | "evening" | "night_curfew";
export type RollStatus = "present" | "absent" | "late" | "on_leave" | "sick_bay";

export interface RollCallEntry {
  member_id: number;
  student_name: string | null;
  room_number: string;
  floor: string;
  bed_code: string | null;
  /** When the open gate pass says the resident is back; set while they are out. */
  expected_return_at: string | null;
  pass_id: number | null;
  /** null until the warden marks the resident. */
  status: RollStatus | null;
  remarks: string;
  /** True when the gate-pass sync set "on_leave", not the warden. */
  auto: boolean;
}

export interface RollCall {
  id: number;
  block_id: number;
  block_name: string;
  call_date: string;
  session_type: RollSession;
  locked: boolean;
  locked_by: number | null;
  locked_at: string | null;
  entries: RollCallEntry[];
  counts: Partial<Record<RollStatus | "unmarked", number>>;
  unmarked: number;
}

export interface RollCallSummary {
  id: number;
  block_id: number;
  block_name: string;
  call_date: string;
  session_type: RollSession;
  locked: boolean;
  marked: number;
  residents: number;
  counts: Partial<Record<RollStatus, number>>;
}

export interface RollAbsence {
  call_id: number;
  call_date: string;
  session_type: RollSession;
  block_name: string;
  locked: boolean;
  member_id: number;
  student_name: string | null;
  status: RollStatus;
  remarks: string;
}

export type Meal = "breakfast" | "lunch" | "snacks" | "dinner";
export type DietType = "veg" | "non_veg" | "special";

export interface MessMenuDay {
  /** 0 = Monday. */
  day_of_week: number;
  breakfast: string;
  lunch: string;
  snacks: string;
  dinner: string;
}

export interface MealPlan {
  member_id: number;
  student_name: string | null;
  diet_type: DietType;
  note: string;
  active: boolean;
}

export interface GuestMeal {
  id: number;
  block_id: number | null;
  meal_date: string;
  meal: Meal;
  guests: number;
  host_member_id: number | null;
  note: string;
}

export type RebateStatus = "pending" | "approved" | "rejected";

export interface MessRebate {
  id: number;
  member_id: number;
  student_name: string | null;
  from_date: string;
  to_date: string;
  reason: string;
  status: RebateStatus;
  decided_by: number | null;
  decided_at: string | null;
  decision_note: string;
  /** Set on approval: days x the flat mess rate. */
  amount: number | null;
  credited: number | null;
  credit_status: "none" | "posted" | "no_account" | "nothing_due";
}

export interface HostelApplication {
  id: number;
  member_id: number;
  student_name: string | null;
  preferred_block_id: number | null;
  preferred_block_name: string | null;
  room_type: "any" | "single" | "shared";
  reason: string;
  status: "pending" | "approved" | "rejected" | "withdrawn";
  decided_by: number | null;
  decided_at: string | null;
  decision_note: string;
  allocation_id: number | null;
  created_at: string | null;
}

export interface MealCount extends Record<DietType, number> {
  residents: number;
  guests: number;
  total: number;
}

/**
 * Residents on a meal plan, minus residents away on a gate pass, plus guest meals.
 * "checked_out" basis = today (overdue students still count as away); "planned_passes" = another day.
 */
export interface MessHeadcount {
  day: string;
  basis: "checked_out" | "planned_passes";
  residents: number;
  on_plan: number;
  away: number;
  no_plan: number;
  meals: Record<Meal, MealCount>;
}

export interface MessFeedback {
  id: number;
  member_id: number;
  student_name: string | null;
  meal_date: string;
  meal: Meal;
  rating: number;
  comment: string;
}

export interface MessMe {
  plan: MealPlan | null;
  rebates: MessRebate[];
  menu: MessMenuDay[];
}

export type ComplaintCategory = "maintenance" | "plumbing" | "electrical" | "carpentry" | "wifi" | "housekeeping" | "cleanliness" | "food" | "security" | "discipline" | "noise" | "other";
export type ComplaintPriority = "low" | "medium" | "high" | "critical";
export type ComplaintStatus = "open" | "assigned" | "in_progress" | "resolved" | "closed";

export interface HostelComplaint {
  id: number;
  /** Through the ticket's room; null for tickets with no room (a Wi-Fi outage, say). */
  block_id: number | null;
  block_name: string | null;
  category: ComplaintCategory;
  title: string;
  description: string;
  priority: ComplaintPriority;
  room_id: number | null;
  room_number: string | null;
  bed_id: number | null;
  blocks_bed: boolean;
  raised_by: number;
  raised_by_name: string | null;
  assigned_to: number | null;
  assigned_to_name: string | null;
  status: ComplaintStatus;
  sla_due_at: string;
  /** Derived: still open past sla_due_at. */
  sla_breached: boolean;
  resolved_at: string | null;
  resolution_note: string;
  created_at: string | null;
}

export interface ComplaintInput {
  category: ComplaintCategory;
  title: string;
  description?: string;
  priority?: ComplaintPriority;
  /** Staff only. A resident's complaint is always about their own room. */
  room_id?: number;
  bed_id?: number;
  blocks_bed?: boolean;
}

export const hostelApi = {
  blocks: async (id: number) => (await api.get<HostelBlock[]>(`${root(id)}/blocks`)).data,
  createBlock: async (id: number, data: BlockInput) => (await api.post<HostelBlock>(`${root(id)}/blocks`, data)).data,
  updateBlock: async (id: number, blockId: number, data: Partial<Pick<BlockInput, "name" | "warden_member_id" | "gender" | "fee_amount" | "curfew_time" | "total_floors">> & { active?: boolean }) =>
    (await api.patch<HostelBlock>(`${root(id)}/blocks/${blockId}`, data)).data,
  saveRooms: async (id: number, blockId: number, rooms: RoomInput[]) =>
    (await api.put<HostelBlock>(`${root(id)}/blocks/${blockId}/rooms`, { rooms })).data,
  occupancy: async (id: number) => (await api.get<HostelOccupancy>(`${root(id)}/occupancy`)).data,
  passesCsv: async (id: number, status?: PassStatus, format: ReportFormat = "csv") =>
    (await api.get<Blob>(`${root(id)}/passes.csv`, { params: { status, ...formatParam(format) }, responseType: "blob" })).data,
  visitorsCsv: async (id: number, format: ReportFormat = "csv") =>
    (await api.get<Blob>(`${root(id)}/visitors.csv`, { params: formatParam(format), responseType: "blob" })).data,
  occupancyCsv: async (id: number, format: ReportFormat = "csv") =>
    (await api.get<Blob>(`${root(id)}/occupancy.csv`, { params: formatParam(format), responseType: "blob" })).data,
  allocate: async (id: number, roomId: number, memberId: number, extra: AllocateInput = {}) =>
    (await api.post<HostelAllocation>(`${root(id)}/rooms/${roomId}/allocations`, { member_id: memberId, ...extra })).data,
  transfer: async (id: number, allocationId: number, data: TransferInput) =>
    (await api.post<HostelAllocation>(`${root(id)}/allocations/${allocationId}/transfer`, data)).data,
  candidates: async (id: number) => (await api.get<HostelCandidate[]>(`${root(id)}/candidates`)).data,
  residents: async (id: number) => (await api.get<HostelResident[]>(`${root(id)}/residents`)).data,
  archive: async (id: number) => (await api.get<ArchivedAllocation[]>(`${root(id)}/archive`)).data,
  transfers: async (id: number, memberId?: number) =>
    (await api.get<HostelTransfer[]>(`${root(id)}/transfers`, { params: { member_id: memberId } })).data,
  setGender: async (id: number, memberId: number, gender: MemberGender) =>
    (await api.put<{ member_id: number; gender: MemberGender }>(`${root(id)}/residents/${memberId}/gender`, { gender })).data,
  clearance: async (id: number, allocationId: number) =>
    (await api.get<HostelClearance>(`${root(id)}/allocations/${allocationId}/clearance`)).data,
  saveClearance: async (id: number, allocationId: number, data: ClearanceInput) =>
    (await api.put<HostelClearance>(`${root(id)}/allocations/${allocationId}/clearance`, data)).data,
  /** Vacates the bed. The server refuses (409) until the checklist is complete and Finance shows nothing due. */
  checkout: async (id: number, allocationId: number) =>
    (await api.post<HostelAllocation>(`${root(id)}/allocations/${allocationId}/checkout`)).data,
  passes: async (id: number, params: { status?: PassStatus; student_user_id?: number } = {}) =>
    (await api.get<HostelPass[]>(`${root(id)}/passes`, { params })).data,
  createPass: async (id: number, data: { kind: PassKind; reason: string; destination?: string; leaves_at: string; returns_at: string }) =>
    (await api.post<HostelPass>(`${root(id)}/passes`, data)).data,
  approvePass: async (id: number, passId: number, note = "") =>
    (await api.post<HostelPass>(`${root(id)}/passes/${passId}/approve`, { note })).data,
  rejectPass: async (id: number, passId: number, note: string) =>
    (await api.post<HostelPass>(`${root(id)}/passes/${passId}/reject`, { note })).data,
  returnPass: async (id: number, passId: number) => (await api.post<HostelPass>(`${root(id)}/passes/${passId}/return`)).data,
  manualPass: async (id: number, data: ManualPassInput) => (await api.post<HostelPass>(`${root(id)}/passes/manual`, data)).data,
  passSlip: async (id: number, passId: number) => (await api.get<PassSlip>(`${root(id)}/passes/${passId}/slip`)).data,
  verifyGuardian: async (id: number, passId: number) =>
    (await api.post<HostelPass>(`${root(id)}/passes/${passId}/verify-guardian`)).data,
  gateOut: async (id: number, passId: number) => (await api.post<HostelPass>(`${root(id)}/passes/${passId}/check-out`)).data,
  gateIn: async (id: number, passId: number) => (await api.post<HostelPass>(`${root(id)}/passes/${passId}/check-in`)).data,
  visitors: async (id: number, day?: string) => (await api.get<HostelVisitor[]>(`${root(id)}/visitors`, { params: { day } })).data,
  logVisitor: async (id: number, data: { member_id: number; visitor_name: string; relation: string; phone: string; id_proof_type?: IdProofType }) =>
    (await api.post<HostelVisitor>(`${root(id)}/visitors`, data)).data,
  visitorCheckout: async (id: number, visitorId: number) =>
    (await api.post<HostelVisitor>(`${root(id)}/visitors/${visitorId}/checkout`)).data,
  me: async (id: number, studentUserId?: number) =>
    (await api.get<HostelMe>(`${root(id)}/me`, { params: { student_user_id: studentUserId } })).data,

  // Roll call
  rollCalls: async (id: number, params: { block_id?: number; day?: string; date_from?: string; date_to?: string } = {}) =>
    (await api.get<RollCallSummary[]>(`${root(id)}/roll-calls`, { params })).data,
  rollAbsences: async (id: number, params: { member_id?: number; date_from?: string; date_to?: string } = {}) =>
    (await api.get<RollAbsence[]>(`${root(id)}/roll-calls/absences`, { params })).data,
  myRollCalls: async (id: number, params: { date_from?: string; date_to?: string } = {}) =>
    (await api.get<MyRollCalls>(`${root(id)}/roll-calls/me`, { params })).data,
  openRollCall: async (id: number, data: { block_id: number; session_type: RollSession; call_date?: string }) =>
    (await api.post<RollCall>(`${root(id)}/roll-calls`, data)).data,
  rollCall: async (id: number, callId: number) => (await api.get<RollCall>(`${root(id)}/roll-calls/${callId}`)).data,
  markRollCall: async (id: number, callId: number, entries: { member_id: number; status: RollStatus; remarks?: string }[]) =>
    (await api.put<RollCall>(`${root(id)}/roll-calls/${callId}/entries`, { entries })).data,
  lockRollCall: async (id: number, callId: number) => (await api.post<RollCall>(`${root(id)}/roll-calls/${callId}/lock`)).data,

  // Mess
  menu: async (id: number) => (await api.get<MessMenuDay[]>(`${root(id)}/mess/menu`)).data,
  saveMenu: async (id: number, days: MessMenuDay[]) => (await api.put<MessMenuDay[]>(`${root(id)}/mess/menu`, { days })).data,
  mealPlans: async (id: number) => (await api.get<MealPlan[]>(`${root(id)}/mess/plans`)).data,
  setMealPlan: async (id: number, memberId: number, data: { diet_type: DietType; note?: string; active?: boolean }) =>
    (await api.put<MealPlan>(`${root(id)}/mess/plans/${memberId}`, data)).data,
  dashboard: async (id: number, days: 1 | 7 | 30) => (await api.get<HostelDashboard>(`${root(id)}/dashboard`, { params: { days } })).data,
  confirmComplaint: async (id: number, complaintId: number) => (await api.post<HostelComplaint>(`${root(id)}/complaints/${complaintId}/confirm`)).data,
  reopenComplaint: async (id: number, complaintId: number) => (await api.post<HostelComplaint>(`${root(id)}/complaints/${complaintId}/reopen`)).data,
  bulkMealPlans: async (id: number, data: { member_ids: number[]; diet_type: DietType; note?: string; active?: boolean }) =>
    (await api.put<MealPlan[]>(`${root(id)}/mess/plans`, data)).data,
  messFeedback: async (id: number, params: { date_from?: string; date_to?: string } = {}) =>
    (await api.get<MessFeedback[]>(`${root(id)}/mess/feedback`, { params })).data,
  giveFeedback: async (id: number, data: { meal: Meal; rating: number; comment?: string; meal_date?: string }) =>
    (await api.post<MessFeedback>(`${root(id)}/mess/feedback`, data)).data,
  messRate: async (id: number) => (await api.get<{ mess_rate_per_day: number | null }>(`${root(id)}/mess/rate`)).data,
  setMessRate: async (id: number, rate: number) => (await api.put<{ mess_rate_per_day: number | null }>(`${root(id)}/mess/rate`, { mess_rate_per_day: rate })).data,
  applications: async (id: number, status?: HostelApplication["status"]) => (await api.get<HostelApplication[]>(`${root(id)}/applications`, { params: { status } })).data,
  applicationBlocks: async (id: number) => (await api.get<{ id: number; name: string; gender_type: string }[]>(`${root(id)}/applications/blocks`)).data,
  myApplications: async (id: number) => (await api.get<HostelApplication[]>(`${root(id)}/applications/me`)).data,
  apply: async (id: number, data: { preferred_block_id?: number; room_type: HostelApplication["room_type"]; reason: string }) =>
    (await api.post<HostelApplication>(`${root(id)}/applications`, data)).data,
  withdrawApplication: async (id: number, applicationId: number) => (await api.post<HostelApplication>(`${root(id)}/applications/${applicationId}/withdraw`)).data,
  approveApplication: async (id: number, applicationId: number, data: { room_id: number; bed_id?: number; gender?: MemberGender; note?: string }) =>
    (await api.post<HostelApplication>(`${root(id)}/applications/${applicationId}/approve`, data)).data,
  rejectApplication: async (id: number, applicationId: number, note: string) => (await api.post<HostelApplication>(`${root(id)}/applications/${applicationId}/reject`, { note })).data,
  messMe: async (id: number, studentUserId?: number) =>
    (await api.get<MessMe>(`${root(id)}/mess/me`, { params: { student_user_id: studentUserId } })).data,
  guestMeals: async (id: number, day?: string) => (await api.get<GuestMeal[]>(`${root(id)}/mess/guests`, { params: { day } })).data,
  logGuestMeal: async (id: number, data: { meal: Meal; guests: number; meal_date?: string; block_id?: number; host_member_id?: number; note?: string }) =>
    (await api.post<GuestMeal>(`${root(id)}/mess/guests`, data)).data,
  headcount: async (id: number, params: { day?: string; block_id?: number } = {}) =>
    (await api.get<MessHeadcount>(`${root(id)}/mess/headcount`, { params })).data,
  rebates: async (id: number, params: { status?: RebateStatus; student_user_id?: number } = {}) =>
    (await api.get<MessRebate[]>(`${root(id)}/mess/rebates`, { params })).data,
  requestRebate: async (id: number, data: { from_date: string; to_date: string; reason?: string }) =>
    (await api.post<MessRebate>(`${root(id)}/mess/rebates`, data)).data,
  approveRebate: async (id: number, rebateId: number, note = "") =>
    (await api.post<MessRebate>(`${root(id)}/mess/rebates/${rebateId}/approve`, { note })).data,
  rejectRebate: async (id: number, rebateId: number, note: string) =>
    (await api.post<MessRebate>(`${root(id)}/mess/rebates/${rebateId}/reject`, { note })).data,

  // Complaints
  complaints: async (id: number, status?: ComplaintStatus | "overdue") =>
    (await api.get<HostelComplaint[]>(`${root(id)}/complaints`, { params: { status } })).data,
  raiseComplaint: async (id: number, data: ComplaintInput) => (await api.post<HostelComplaint>(`${root(id)}/complaints`, data)).data,
  assignComplaint: async (id: number, complaintId: number, memberId: number) =>
    (await api.post<HostelComplaint>(`${root(id)}/complaints/${complaintId}/assign`, { member_id: memberId })).data,
  setComplaintBed: async (id: number, complaintId: number, data: { blocks_bed: boolean; bed_id?: number }) =>
    (await api.post<HostelComplaint>(`${root(id)}/complaints/${complaintId}/bed-block`, data)).data,
  moveComplaint: async (id: number, complaintId: number, status: "in_progress" | "resolved" | "closed", note = "") =>
    (await api.post<HostelComplaint>(`${root(id)}/complaints/${complaintId}/status`, { status, note })).data,
};

/** The resident's own roll-call history (Excel hostel matrix: View Own Attendance). */
export interface MyRollCallEntry {
  call_id: number;
  call_date: string;
  session_type: string;
  block_name: string;
  status: string;
  remarks: string;
}
export interface MyRollCalls {
  entries: MyRollCallEntry[];
  summary: { present: number; absent: number; late: number; sick?: number; total: number };
}
