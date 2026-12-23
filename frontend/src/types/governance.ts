/** Campus Superadmin governance (Phase SA1). Mirrors backend schemas/campus_governance.py and services/governance.py. */
export type PlanTier = "STARTER" | "GROWTH" | "ENTERPRISE";
export type ModuleKey = "ADMISSIONS" | "HOSTEL" | "TRANSPORT" | "FINANCE" | "EXAMS" | "LIBRARY" | "ONLINE_PAYMENTS" | "NOTICES";
export type ProviderType = "PAYMENT_GATEWAY" | "SMTP_EMAIL" | "SMS_WHATSAPP" | "GPS_TRACKER" | "BIOMETRIC" | "SSO";
export type AuditModule = "AUTH" | "RBAC" | "FINANCE" | "EXAMS" | "HOSTEL" | "TRANSPORT" | "ADMISSIONS" | "SETTINGS" | "SYSTEM";
export type Severity = "INFO" | "WARNING" | "CRITICAL";
export type OverrideType = "RECEIPT_REVERSAL" | "EXAM_FORCE_UNLOCK" | "CLEARANCE_OVERRIDE" | "MAINTENANCE_TOGGLE";

export interface PlanLimits { maxStudents: number; maxStaff: number; maxStorageGb: number; maxMonthlySms: number; maxApiCalls: number }
export interface SubscriptionPlan {
  institutionId: number; planName: string; tier: PlanTier; billingCycle: "MONTHLY" | "ANNUAL";
  status: "ACTIVE" | "TRIAL" | "PAST_DUE"; renewalDate: string | null; limits: PlanLimits;
}
export interface UsageSnapshot {
  institutionId: number; activeStudents: number; activeStaff: number; storageUsedGb: number;
  smsUsedThisMonth: number; apiCallsThisMonth: number; activeUsers24h: number;
}
export interface ModuleFeatureFlag { moduleKey: ModuleKey; label: string; enabled: boolean; updatedBy: string; updatedAt: string | null }
export interface IntegrationConfig {
  id: number; providerType: ProviderType; providerName: string; isEnabled: boolean; publicConfigJson: Record<string, unknown>;
  maskedSecretPreview: string; lastTestedAt: string | null; lastTestStatus: "UNTESTED" | "HEALTHY" | "FAILED"; lastTestError: string | null;
}
export interface IntegrationInput {
  providerType: ProviderType; providerName: string; isEnabled: boolean; publicConfigJson: Record<string, unknown>;
  /** Write only. Omit to keep the saved secret. */
  secret?: string;
}
export interface ApiKeyRecord {
  id: number; name: string; prefix: string; scopes: string[]; createdBy: string; lastUsedAt: string | null;
  expiresAt: string | null; status: "ACTIVE" | "REVOKED";
}
export interface WebhookSubscription { id: number; url: string; events: string[]; isActive: boolean; lastDeliveryStatus: string; failureCount: number }
export interface MaintenanceMode { enabled: boolean; message: string; estimatedReturnAt: string | null; updatedBy: string }
export interface SecurityPolicy {
  minPasswordLength: number; requireSpecialChar: boolean; sessionTimeoutMinutes: number; maxFailedLogins: number;
  maintenanceMode: MaintenanceMode;
}
export interface ActiveUserSession {
  sessionId: string; userId: number; userName: string; role: string; ipAddress: string; userAgent: string;
  lastActiveAt: string; isCurrent: boolean;
}
export interface SystemAuditLog {
  id: number; actorId: number | null; actorName: string; actorRole: string; module: AuditModule; action: string; severity: Severity;
  targetType: string; targetId: string; targetLabel: string; beforeSummary: string | null; afterSummary: string | null;
  reason: string | null; ipAddress: string; createdAt: string;
}
export interface OverrideActionLog {
  id: number; overrideType: OverrideType; targetId: string; reason: string; executedBy: string; executedAt: string; status: "EXECUTED" | "FAILED";
}
export interface OverrideInput { overrideType: OverrideType; targetId: number; reason: string; examCycleId?: number; enabled?: boolean }
export interface Campus { id?: number; code: string; name: string; city: string; status: "ACTIVE" | "INACTIVE"; head?: string }
export interface InstitutionProfile {
  institutionId: number; name: string; code: string; affiliationNo: string; logoUrl: string; officialSealUrl: string;
  address: string; supportEmail: string; supportPhone: string; campuses: Campus[];
}
export interface BackupSnapshot {
  id: number; type: "SCHEDULED" | "MANUAL"; sizeMb: number; status: "COMPLETED" | "RUNNING" | "FAILED";
  createdBy: string; createdAt: string; downloadable: boolean;
}
export interface SuperadminDashboard {
  kpis: {
    activeUsers: { activeUsers24h: number; seatsUsed: number; seatLimit: number; seatPct: number };
    collection: { collected: number; billed: number; collectionRatePct: number; institutions: number };
    security: { alerts24h: number; failedLogins24h: number };
    health: { score: number; databaseOk: boolean; cacheOk: boolean; integrationsEnabled: number; integrationsFailed: number };
  };
  moduleActivity: { module: AuditModule; events: number }[];
  planQuota: { key: string; label: string; used: number; limit: number; pct: number }[];
  financialRollup: { month: string; collected: number }[];
  topOverrides: OverrideActionLog[];
  topAlerts: SystemAuditLog[];
}
export interface ActivityHistory { since: string | null; days: { day: string; activeUsers: number; apiRequests: number }[] }
export interface PlatformInvoice {
  invoiceNo: string; periodStart: string | null; periodEnd: string | null; amount: number; currency: string; status: string; url: string | null;
}
export interface AcademicPeriod { id: number; name: string; startDate: string; endDate: string; active: boolean; completed: boolean; locked: boolean }
export interface AcademicPeriods { years: AcademicPeriod[]; terms: AcademicPeriod[] }
export interface RolloverInput { label: string; startDate: string; endDate: string; confirm: string; lockPrevious: boolean }
export interface LookupHit { id: number; label: string; detail: string; cycles?: { id: number; name: string }[] }
export interface AuditFilters { q?: string; module?: AuditModule | ""; severity?: Severity | ""; start?: string; end?: string }
