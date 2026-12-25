/** Campus governance client. /superadmin answers only the SILEOS Superadmin; /administration also the campus admin, for their own campus. */
import { api } from "./axios";
import type {
  AcademicPeriods, ActivityHistory, AuditFilters, DashboardRange, LookupHit, ActiveUserSession, ApiKeyRecord, PlatformInvoice, RolloverInput, BackupSnapshot, InstitutionProfile, IntegrationConfig, IntegrationInput,
  ModuleFeatureFlag, ModuleKey, OverrideActionLog, OverrideInput, SecurityPolicy, SubscriptionPlan,
  SuperadminDashboard, SystemAuditLog, UsageSnapshot, WebhookSubscription,
} from "@/types/governance";
import type { SaasInvoice } from "@/types/subscription";
import type { CampusProfileSummary } from "@/types/campus-profile";

const SUPER = "/superadmin";
const ADMIN = "/administration";
const get = <T>(path: string, params?: object) => api.get<T>(path, { params }).then((r) => r.data);
const post = <T>(path: string, body?: object, params?: object) => api.post<T>(path, body ?? {}, { params }).then((r) => r.data);
const put = <T>(path: string, body: object, params?: object) => api.put<T>(path, body, { params }).then((r) => r.data);
const del = <T>(path: string, params?: object) => api.delete<T>(path, { params }).then((r) => r.data);
/** Empty filters are left out; the server rejects an empty date. */
const clean = (params: object) => Object.fromEntries(Object.entries(params).filter(([, value]) => value !== "" && value !== undefined));
const at = (institutionId?: number) => (institutionId ? { institutionId } : undefined);

export const governanceApi = {
  dashboard: (range: DashboardRange = "30d") => get<SuperadminDashboard>(`${SUPER}/dashboard`, { range }),
  overrides: () => get<OverrideActionLog[]>(`${ADMIN}/overrides`),
  executeOverride: (body: OverrideInput) => post<OverrideActionLog>(`${ADMIN}/overrides`, body),
  auditLogs: (params: AuditFilters & { limit?: number; offset?: number } = {}) =>
    get<{ total: number; items: SystemAuditLog[] }>(`${ADMIN}/audit-logs`, clean(params)),
  auditExport: (params: AuditFilters, format: "csv" | "json" = "csv") => api.get<Blob>(`${ADMIN}/audit-logs/export`, { params: { ...clean(params), format }, responseType: "blob" }).then((r) => r.data),
  lookup: (kind: "receipts" | "sheets" | "students", q: string) => get<LookupHit[]>(`${ADMIN}/lookup/${kind}`, { q }),
  sessions: () => get<ActiveUserSession[]>(`${ADMIN}/sessions`),
  revokeSession: (sessionId: string) => del<{ revokedUserId: number }>(`${ADMIN}/sessions/${sessionId}`),
  setMaintenance: (body: { enabled: boolean; message: string; estimatedReturnAt?: string | null; reason: string }) =>
    put<SecurityPolicy>(`${SUPER}/maintenance`, body),

  plan: (id?: number) => get<SubscriptionPlan>(`${ADMIN}/plan`, at(id)),
  savePlan: (body: Omit<SubscriptionPlan, "institutionId">, id?: number) => put<SubscriptionPlan>(`${ADMIN}/plan`, body, at(id)),
  campusProfile: () => get<CampusProfileSummary>(`${ADMIN}/campus-profile`),
  subscriptionInvoices: () => get<SaasInvoice[]>(`${ADMIN}/subscription-invoices`),
  subscriptionInvoice: (invoiceId: number) => api.get<Blob>(`${ADMIN}/subscription-invoices/${invoiceId}/download`, { responseType: "blob" }).then((r) => r.data),
  seats: () => get<Record<string, { used: number; limit: number | null; pct: number | null; warning: boolean }>>(`${ADMIN}/seats`),
  usage: (id?: number) => get<UsageSnapshot>(`${ADMIN}/usage`, at(id)),
  featureFlags: (id?: number) => get<ModuleFeatureFlag[]>(`${ADMIN}/feature-flags`, at(id)),
  setFeatureFlag: (key: ModuleKey, enabled: boolean, id?: number) => put<ModuleFeatureFlag>(`${ADMIN}/feature-flags/${key}`, { enabled }, at(id)),
  integrations: (id?: number) => get<IntegrationConfig[]>(`${ADMIN}/integrations`, at(id)),
  saveIntegration: (body: IntegrationInput, integrationId?: number, id?: number) =>
    integrationId
      ? put<IntegrationConfig>(`${ADMIN}/integrations/${integrationId}`, body, at(id))
      : post<IntegrationConfig>(`${ADMIN}/integrations`, body, at(id)),
  testIntegration: (integrationId: number, id?: number) => post<IntegrationConfig>(`${ADMIN}/integrations/${integrationId}/test`, {}, at(id)),
  deleteIntegration: (integrationId: number, id?: number) => del<{ deleted: number }>(`${ADMIN}/integrations/${integrationId}`, at(id)),
  apiKeys: (id?: number) => get<ApiKeyRecord[]>(`${ADMIN}/api-keys`, at(id)),
  /** `key` is returned once, at creation. */
  createApiKey: (body: { name: string; scopes: string[]; expiresAt?: string | null }, id?: number) =>
    post<ApiKeyRecord & { key: string }>(`${ADMIN}/api-keys`, body, at(id)),
  revokeApiKey: (keyId: number, id?: number) => post<ApiKeyRecord>(`${ADMIN}/api-keys/${keyId}/revoke`, {}, at(id)),
  webhooks: (id?: number) => get<WebhookSubscription[]>(`${ADMIN}/webhooks`, at(id)),
  saveWebhook: (body: { url: string; events: string[]; isActive: boolean }, webhookId?: number, id?: number) =>
    webhookId ? put<WebhookSubscription>(`${ADMIN}/webhooks/${webhookId}`, body, at(id)) : post<WebhookSubscription>(`${ADMIN}/webhooks`, body, at(id)),
  deleteWebhook: (webhookId: number, id?: number) => del<{ deleted: number }>(`${ADMIN}/webhooks/${webhookId}`, at(id)),
  securityPolicy: () => get<SecurityPolicy>(`${ADMIN}/security-policy`),
  saveSecurityPolicy: (body: Omit<SecurityPolicy, "maintenanceMode">) => put<SecurityPolicy>(`${ADMIN}/security-policy`, body),
  institutionProfile: (id?: number) => get<InstitutionProfile>(`${ADMIN}/institution-profile`, at(id)),
  saveInstitutionProfile: (body: Omit<InstitutionProfile, "institutionId">, id?: number) =>
    put<InstitutionProfile>(`${ADMIN}/institution-profile`, body, at(id)),
  backups: () => get<BackupSnapshot[]>(`${ADMIN}/backups`),
  createBackup: () => post<BackupSnapshot>(`${ADMIN}/backups`),
  downloadBackup: (snapshotId: number) => api.get<Blob>(`${ADMIN}/backups/${snapshotId}/download`, { responseType: "blob", timeout: 600_000 }).then((r) => r.data),
  testWebhook: (webhookId: number, id?: number) => post<WebhookSubscription & { error: string | null }>(`${ADMIN}/webhooks/${webhookId}/test`, {}, at(id)),
  activity: (id?: number) => get<ActivityHistory>(`${ADMIN}/activity`, at(id)),
  billingHistory: (id?: number) => get<{ available: boolean; items: PlatformInvoice[] }>(`${ADMIN}/billing-history`, at(id)),
  academicPeriods: (id?: number) => get<AcademicPeriods>(`${ADMIN}/academic-periods`, at(id)),
  setPeriodLock: (kind: "year" | "term", periodId: number, locked: boolean, id?: number) => {
    const path = `${ADMIN}/academic-periods/${kind}/${periodId}/lock`;
    return locked ? put<AcademicPeriods>(path, {}, at(id)) : del<AcademicPeriods>(path, at(id));
  },
  rollover: (body: RolloverInput, id?: number) => post<AcademicPeriods>(`${ADMIN}/rollover`, body, at(id)),
};
