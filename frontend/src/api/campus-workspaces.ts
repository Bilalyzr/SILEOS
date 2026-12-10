/**
 * Typed service adapters for the three dedicated workspaces (Phase 3):
 * Finance, Hostel and Transport.
 *
 * Endpoints marked `TODO(api)` are net-new sub-pages: the adapter returns
 * typed empty data and the page renders an "awaiting backend" state, so the
 * workspace navigation is complete before the backend ships.
 */
import { api } from "./axios";

const ROOT = "/institutions";

// ---------------------------------------------------------------------------
// Finance
// ---------------------------------------------------------------------------

export interface FeeSummary {
  currency?: string;
  totals?: { assessed?: number; paid?: number; outstanding?: number };
  accounts?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface FeeAssignmentRow {
  id: number;
  student_name?: string;
  student_email?: string;
  plan?: string;
  status?: string;
  total?: number;
  paid?: number;
  outstanding?: number;
  due_date?: string;
  [key: string]: unknown;
}

export interface AgingRow {
  bucket?: string;
  students?: number;
  amount?: number;
  [key: string]: unknown;
}

export const financeWorkspace = {
  /** GET /fees/summary — collection KPIs. */
  summary: (institutionId: number) =>
    api.get<FeeSummary>(`${ROOT}/${institutionId}/fees/summary`).then((r) => r.data),
  /** GET /fees/assignments — the fee accounts list. */
  assignments: (institutionId: number) =>
    api.get<FeeAssignmentRow[]>(`${ROOT}/${institutionId}/fees/assignments`).then((r) => r.data),
  /** GET /fees/aging — 30/60/90+ buckets. */
  aging: (institutionId: number) =>
    api.get<AgingRow[]>(`${ROOT}/${institutionId}/fees/aging`).then((r) => r.data),
  /** POST /fees/assignments/{id}/payments — record a payment at the desk. */
  recordPayment: (institutionId: number, assignmentId: number, body: { amount: number; mode?: string; reference?: string }) =>
    api.post(`${ROOT}/${institutionId}/fees/assignments/${assignmentId}/payments`, body).then((r) => r.data),
  /** GET /fees/collection.csv — export. */
  collectionCsvUrl: (institutionId: number) =>
    `${ROOT}/${institutionId}/fees/collection.csv`,

  /** TODO(api): scholarships/concessions list + approval — backend pending. */
  scholarships: async (_institutionId: number): Promise<
    { id: number; student: string; kind: string; amount: number; status: string }[]
  > => [],

  /** TODO(api): campus expenses and vendor payouts — backend pending. */
  expenses: async (_institutionId: number): Promise<
    { id: number; vendor: string; category: string; amount: number; status: string; date: string }[]
  > => [],
};

// ---------------------------------------------------------------------------
// Hostel
// ---------------------------------------------------------------------------

export interface HostelBlock {
  id: number;
  name: string;
  gender?: string;
  rooms?: number;
  capacity?: number;
  allocated?: number;
  warden?: string;
  [key: string]: unknown;
}

export interface HostelResident {
  member_id: number;
  student: string;
  room?: string;
  block?: string;
  emergency_contact?: string;
  fee_status?: string;
  [key: string]: unknown;
}

export interface HostelPass {
  id: number;
  student: string;
  kind?: string;
  from_at?: string;
  to_at?: string;
  status?: string;
  [key: string]: unknown;
}

export const hostelWorkspace = {
  /** GET /hostel/blocks — blocks, rooms and bed counts. */
  blocks: (institutionId: number) =>
    api.get<HostelBlock[]>(`${ROOT}/${institutionId}/hostel/blocks`).then((r) => r.data),
  /** GET /hostel/occupancy — bed occupancy summary. */
  occupancy: (institutionId: number) =>
    api.get<Record<string, unknown>>(`${ROOT}/${institutionId}/hostel/occupancy`).then((r) => r.data),
  /** GET /hostel/passes — outing/leave request queue. */
  passes: (institutionId: number) =>
    api.get<HostelPass[]>(`${ROOT}/${institutionId}/hostel/passes`).then((r) => r.data),
  /** POST /hostel/passes/{id}/approve|reject — decide a pass. */
  decidePass: (institutionId: number, passId: number, action: "approve" | "reject") =>
    api.post(`${ROOT}/${institutionId}/hostel/passes/${passId}/${action}`, {}).then((r) => r.data),

  /** TODO(api): resident directory with room + emergency contact — backend pending. */
  residents: async (_institutionId: number): Promise<HostelResident[]> => [],

  /** TODO(api): daily night roll-call + absent alerts — backend pending. */
  rollCall: async (_institutionId: number): Promise<
    { id: number; room: string; student: string; present: boolean }[]
  > => [],

  /** TODO(api): weekly menu, meal headcount, meal plans — backend pending. */
  mess: async (_institutionId: number): Promise<
    { id: number; day: string; menu: string; headcount: number }[]
  > => [],

  /** TODO(api): room/facility maintenance tickets — backend pending. */
  complaints: async (_institutionId: number): Promise<
    { id: number; room: string; issue: string; status: string; raised_by: string }[]
  > => [],
};

// ---------------------------------------------------------------------------
// Transport
// ---------------------------------------------------------------------------

export interface TransportRoute {
  id: number;
  name: string;
  stops?: number;
  students?: number;
  capacity?: number;
  fee_zone?: string;
  [key: string]: unknown;
}

export interface TransportVehicle {
  id: number;
  registration: string;
  capacity?: number;
  insurance_expiry?: string;
  fc_expiry?: string;
  [key: string]: unknown;
}

export interface TransportDriver {
  id: number;
  name: string;
  license_expiry?: string;
  route?: string;
  attendant?: string;
  [key: string]: unknown;
}

export const transportWorkspace = {
  /** GET /transport/routes — routes, stops and occupancy. */
  routes: (institutionId: number) =>
    api.get<TransportRoute[]>(`${ROOT}/${institutionId}/transport/routes`).then((r) => r.data),
  /** POST /transport/routes — create a route with stops. */
  createRoute: (institutionId: number, body: { name: string; stops?: unknown }) =>
    api.post(`${ROOT}/${institutionId}/transport/routes`, body).then((r) => r.data),

  /** TODO(api): fleet registry with insurance/FC expiry — backend pending. */
  vehicles: async (_institutionId: number): Promise<TransportVehicle[]> => [],

  /** TODO(api): drivers & attendants with licence expiry — backend pending. */
  drivers: async (_institutionId: number): Promise<TransportDriver[]> => [],

  /** TODO(api): student/staff bus-pass allocation — backend pending. */
  allocation: async (_institutionId: number): Promise<
    { id: number; student: string; route: string; pass_status: string; fee_status: string }[]
  > => [],

  /** TODO(api): daily trip departure/arrival logs + incidents — backend pending. */
  tripLogs: async (_institutionId: number): Promise<
    { id: number; route: string; departure: string; arrival: string; incident?: string }[]
  > => [],

  /** TODO(api): fuel logs, servicing schedule, repair tickets — backend pending. */
  maintenance: async (_institutionId: number): Promise<
    { id: number; vehicle: string; kind: string; due_at: string; status: string }[]
  > => [],
};
