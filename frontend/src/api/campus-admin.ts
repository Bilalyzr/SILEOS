/**
 * Typed adapters for the Phase 4 admin core workspaces: Admissions, People,
 * Batches, Staff, Resources and Administration. Existing endpoints are wired
 * directly; net-new sub-pages carry `TODO(api)` adapters returning typed
 * empty data.
 */
import { api } from "./axios";

const ROOT = "/institutions";

// ---------------------------------------------------------------------------
// Admissions (existing endpoints)
// ---------------------------------------------------------------------------

export const admissionsWorkspace = {
  summary: (institutionId: number) =>
    api.get<Record<string, unknown>>(`${ROOT}/${institutionId}/admissions/summary`).then((r) => r.data),
  programs: (institutionId: number) =>
    api.get<Record<string, unknown>[]>(`${ROOT}/${institutionId}/admissions/programs`).then((r) => r.data),
  intakes: (institutionId: number) =>
    api.get<Record<string, unknown>[]>(`${ROOT}/${institutionId}/admissions/intakes`).then((r) => r.data),
  applications: (institutionId: number) =>
    api.get<Record<string, unknown>[]>(`${ROOT}/${institutionId}/admissions/applications`).then((r) => r.data),
  learners: (institutionId: number) =>
    api.get<Record<string, unknown>[]>(`${ROOT}/${institutionId}/admissions/learners`).then((r) => r.data),
  /** PATCH application stage — verify/approve/reject transitions. */
  setStage: (institutionId: number, applicationId: number, stage: string) =>
    api.patch(`${ROOT}/${institutionId}/admissions/applications/${applicationId}/stage`, { stage }).then((r) => r.data),
  patchApplication: (institutionId: number, applicationId: number, body: Record<string, unknown>) =>
    api.patch(`${ROOT}/${institutionId}/admissions/applications/${applicationId}`, body).then((r) => r.data),

  /** TODO(api): admission inquiries log — backend pending. */
  inquiries: async (_institutionId: number): Promise<{ id: number; contact: string; program: string; status: string }[]> => [],
  /** TODO(api): interview schedule — backend pending. */
  interviews: async (_institutionId: number): Promise<{ id: number; applicant: string; at: string; panel: string }[]> => [],
  /** TODO(api): admission settings — backend pending. */
  settings: async (_institutionId: number): Promise<Record<string, unknown>> => ({}),
};

// ---------------------------------------------------------------------------
// People / Batches / Staff (overview members + TODO(api) net-new)
// ---------------------------------------------------------------------------

export const peopleWorkspace = {
  /** Members come from the institution overview. */
  overview: (institutionId: number) =>
    api.get<Record<string, unknown>>(`${ROOT}/${institutionId}`).then((r) => r.data),

  /** TODO(api): attendance & conduct records — backend pending. */
  conduct: async (_institutionId: number): Promise<{ id: number; student: string; conduct: string; note: string }[]> => [],
  /** TODO(api): ID documents & verification — backend pending. */
  documents: async (_institutionId: number): Promise<{ id: number; student: string; document: string; verified: boolean }[]> => [],
  /** TODO(api): guardian directory — backend pending. */
  guardians: async (_institutionId: number): Promise<{ id: number; guardian: string; ward: string; phone: string }[]> => [],
  /** TODO(api): transfers & alumni — backend pending. */
  transfers: async (_institutionId: number): Promise<{ id: number; student: string; kind: string; at: string }[]> => [],
};

export const batchesWorkspace = {
  /** TODO(api): mentor assignments — backend pending. */
  mentors: async (_institutionId: number): Promise<{ id: number; batch: string; mentor: string }[]> => [],
  /** TODO(api): sectioning — backend pending. */
  sectioning: async (_institutionId: number): Promise<{ id: number; batch: string; section: string; students: number }[]> => [],
  /** TODO(api): promotions — backend pending. */
  promotions: async (_institutionId: number): Promise<{ id: number; batch: string; to_batch: string; students: number }[]> => [],
};

export const staffWorkspace = {
  /** GET /staff/leave/report — leave summary (manager+). */
  leaveReport: (institutionId: number) =>
    api.get<Record<string, unknown>>(`${ROOT}/${institutionId}/staff/leave/report`).then((r) => r.data),

  /** TODO(api): staff directory with workload — backend pending. */
  directory: async (_institutionId: number): Promise<{ id: number; name: string; department: string; role: string }[]> => [],
  /** TODO(api): workload distribution — backend pending. */
  workload: async (_institutionId: number): Promise<{ id: number; teacher: string; periods: number; batches: number }[]> => [],
  /** TODO(api): payroll info — backend pending. */
  payroll: async (_institutionId: number): Promise<{ id: number; name: string; cycle: string; status: string }[]> => [],
};

// ---------------------------------------------------------------------------
// Resources (existing resources endpoints + TODO(api) net-new)
// ---------------------------------------------------------------------------

export const resourcesWorkspace = {
  /** GET /resources — the campus resource list. */
  list: (institutionId: number) =>
    api.get<Record<string, unknown>[]>(`${ROOT}/${institutionId}/resources`).then((r) => r.data),

  /** TODO(api): asset inventory — backend pending. */
  inventory: async (_institutionId: number): Promise<{ id: number; asset: string; qty: number; condition: string }[]> => [],
  /** TODO(api): issue & return register — backend pending. */
  issueReturn: async (_institutionId: number): Promise<{ id: number; asset: string; issued_to: string; returned: boolean }[]> => [],
  /** TODO(api): procurement requests — backend pending. */
  procurement: async (_institutionId: number): Promise<{ id: number; item: string; vendor: string; status: string }[]> => [],
};

// ---------------------------------------------------------------------------
// Administration (existing branding/billing/control-plane + TODO(api) audit)
// ---------------------------------------------------------------------------

export const administrationWorkspace = {
  /** GET /branding — campus profile. */
  branding: (institutionId: number) =>
    api.get<Record<string, unknown>>(`${ROOT}/${institutionId}/branding`).then((r) => r.data),
  /** PUT /branding — save campus profile. */
  saveBranding: (institutionId: number, body: { title: string; subtitle?: string }) =>
    api.put(`${ROOT}/${institutionId}/branding`, body).then((r) => r.data),
  /** GET /billing — plan & usage status. */
  billingStatus: (institutionId: number) =>
    api.get<Record<string, unknown>>(`${ROOT}/${institutionId}/billing`).then((r) => r.data),
  /** GET /control-plane — trust & integrations overview. */
  controlPlane: (institutionId: number) =>
    api.get<Record<string, unknown>>(`${ROOT}/${institutionId}/control-plane`).then((r) => r.data),

  /** TODO(api): audit log feed — backend pending. */
  auditLogs: async (_institutionId: number): Promise<{ id: number; actor: string; action: string; at: string }[]> => [],
};
