/** SILEOS platform-owner shapes. Mirrors backend schemas/subscription.py and services/platform_*.py. */
export type Tier = "STARTER" | "GROWTH" | "ENTERPRISE";
export type TenantStatus = "ACTIVE" | "TRIAL" | "GRACE" | "PAST_DUE" | "SUSPENDED";

export interface Seat { used: number; limit: number | null; pct: number | null; warning: boolean }
export interface Quotas { maxStudents: number | null; maxStaff: number | null; maxStorageGb: number | null; maxMonthlySms: number | null }
/** Per-campus limits on top of the tier; null follows the tier. */
export interface TierOverrides { maxMembers: number | null; maxBatches: number | null; maxCourses: number | null; maxCampuses: number | null }
export type BillingCycle = "MONTHLY" | "ANNUAL" | "LIFETIME";

export interface Subscription {
  institutionId: number; name: string; planName: string; tier: Tier; billingCycle: BillingCycle; status: TenantStatus;
  overrides?: TierOverrides; preset?: string | null; isCustomized?: boolean; currency?: string; startDate?: string | null;
  renewalDate: string | null; graceEndsOn: string | null; daysToRenewal: number | null; price: number | null;
  limits: Quotas & Partial<TierOverrides>; seats: { students: Seat; staff: Seat }; modules: { key: string; enabled: boolean }[];
}

export interface SubscriptionInput {
  tier: Tier; billingCycle: BillingCycle; status: TenantStatus; renewalDate: string | null; graceEndsOn: string | null;
  price: number | null; limits: Quotas & Partial<TierOverrides>;
}

export interface CampusAdminAccount {
  userId: number; name: string; email: string; memberRole: string; status: "active" | "suspended"; lastActiveAt: string | null; primary: boolean;
}
export interface OneTimePassword { email: string; temporaryPassword: string }
export interface SaasInvoice {
  id: number; number: string; periodStart: string; periodEnd: string; amount: number; currency: string; status: "DUE" | "PAID" | "VOID";
  issuedAt: string | null; paidAt: string | null;
}
export interface SubscriptionEvent {
  id: number; actorName: string; action: string; targetLabel: string; beforeSummary: string | null; afterSummary: string | null; createdAt: string | null;
}
export interface SubscriptionDashboardData {
  subscription: Subscription;
  usage: { activeStudents: number; activeStaff: number; storageUsedGb: number; smsUsedThisMonth: number };
  admin: CampusAdminAccount | null;
  events: SubscriptionEvent[];
  billingTrend: SaasInvoice[];
}
