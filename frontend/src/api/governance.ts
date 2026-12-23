/** Campus Superadmin governance client. Every route answers 403 to any other account. */
import { api } from "./axios";
import type {
  AcademicPeriods, ActivityHistory, ActiveUserSession, ApiKeyRecord, PlatformInvoice, RolloverInput, AuditModule, BackupSnapshot, InstitutionProfile, IntegrationConfig, IntegrationInput,
  ModuleFeatureFlag, ModuleKey, OverrideActionLog, OverrideInput, SecurityPolicy, Severity, SubscriptionPlan,
  SuperadminDashboard, SystemAuditLog, UsageSnapshot, WebhookSubscription,
} from "@/types/governance";

const SUPER = "/superadmin";
const ADMIN = "/administration";
const get = <T>(path: string, params?: object) => api.get<T>(path, { params }).then((r) => r.data);
const post = <T>(path: string, body?: object, params?: object) => api.post<T>(path, body ?? {}, { params }).then((r) => r.data);
const put = <T>(path: string, body: object, params?: object) => api.put<T>(path, body, { params }).then((r) => r.data);
const del = <T>(path: string, params?: object) => api.delete<T>(path, { params }).then((r) => r.data);
const at = (institutionId?: number) => (institutionId ? { institutionId } : undefined);

export const governanceApi = {
  dashboard: () => get<SuperadminDashboard>(`${SUPER}/dashboard`),
  overrides: () => get<OverrideActionLog[]>(`${SUPER}/overrides`),
  executeOverride: (body: OverrideInput) => post<OverrideActionLog>(`${SUPER}/overrides`, body),
  auditLogs: (params: { module?: AuditModule; severity?: Severity; limit?: number; offset?: number } = {}) =>
    get<{ total: number; items: SystemAuditLog[] }>(`${SUPER}/audit-logs`, params),
  sessions: () => get<ActiveUserSession[]>(`${SUPER}/sessions`),
  revokeSession: (sessionId: string) => del<{ revokedUserId: number }>(`${SUPER}/sessions/${sessionId}`),
  setMaintenance: (body: { enabled: boolean; message: string; estimatedReturnAt?: string | null; reason: string }) =>
    put<SecurityPolicy>(`${SUPER}/maintenance`, body),

  plan: (id?: number) => get<SubscriptionPlan>(`${ADMIN}/plan`, at(id)),
  savePlan: (body: Omit<SubscriptionPlan, "institutionId">, id?: number) => put<SubscriptionPlan>(`${ADMIN}/plan`, body, at(id)),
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
  activity: (id?: number) => get<ActivityHistory>(`${ADMIN}/activity`, at(id)),
  billingHistory: (id?: number) => get<{ available: boolean; items: PlatformInvoice[] }>(`${ADMIN}/billing-history`, at(id)),
  academicPeriods: (id?: number) => get<AcademicPeriods>(`${ADMIN}/academic-periods`, at(id)),
  setPeriodLock: (kind: "year" | "term", periodId: number, locked: boolean, id?: number) => {
    const path = `${ADMIN}/academic-periods/${kind}/${periodId}/lock`;
    return locked ? put<AcademicPeriods>(path, {}, at(id)) : del<AcademicPeriods>(path, at(id));
  },
  rollover: (body: RolloverInput, id?: number) => post<AcademicPeriods>(`${ADMIN}/rollover`, body, at(id)),
};
