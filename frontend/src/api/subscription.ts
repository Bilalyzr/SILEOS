/** SILEOS platform-owner client: /api/v1/superadmin/{tenants,subscriptions}. Superadmin only. */
import { api } from "./axios";
import type {
  CampusAdminAccount, OneTimePassword, SaasInvoice, Subscription, SubscriptionDashboardData, SubscriptionEvent, SubscriptionInput,
} from "@/types/subscription";

const SUBS = "/superadmin/subscriptions";
const admins = (id: number) => `/superadmin/tenants/${id}/admins`;
const data = <T>(request: Promise<{ data: T }>) => request.then((r) => r.data);

export const subscriptionApi = {
  tenants: () => data(api.get<Subscription[]>("/superadmin/tenants")),
  dashboard: (institutionId: number) => data(api.get<SubscriptionDashboardData>(`${SUBS}/dashboard`, { params: { institutionId } })),
  save: (id: number, body: SubscriptionInput) => data(api.put<Subscription>(`${SUBS}/${id}`, body)),
  setModule: (id: number, key: string, enabled: boolean) => data(api.put<Subscription>(`${SUBS}/${id}/modules/${key}`, { enabled })),
  events: (id: number) => data(api.get<SubscriptionEvent[]>(`${SUBS}/${id}/events`)),
  invoices: (id: number) => data(api.get<SaasInvoice[]>(`${SUBS}/${id}/invoices`)),
  createInvoice: (id: number, body: { periodStart: string; periodEnd: string; amount: number }) => data(api.post<SaasInvoice>(`${SUBS}/${id}/invoices`, body)),
  markPaid: (id: number, invoiceId: number) => data(api.post<SaasInvoice>(`${SUBS}/${id}/invoices/${invoiceId}/paid`, {})),
  downloadInvoice: (id: number, invoiceId: number) => data(api.get<Blob>(`${SUBS}/${id}/invoices/${invoiceId}/download`, { responseType: "blob" })),
  admins: (id: number) => data(api.get<CampusAdminAccount[]>(admins(id))),
  addAdmin: (id: number, body: { fullName: string; email: string }) => data(api.post<OneTimePassword>(admins(id), body)),
  editAdmin: (id: number, userId: number, body: { fullName: string; email: string }) => data(api.put<CampusAdminAccount[]>(`${admins(id)}/${userId}`, body)),
  resetAccess: (id: number, userId: number) => data(api.post<OneTimePassword>(`${admins(id)}/${userId}/reset-access`, {})),
  setAdminStatus: (id: number, userId: number, status: "active" | "suspended") => data(api.post<CampusAdminAccount[]>(`${admins(id)}/${userId}/status`, { status })),
  makePrimary: (id: number, userId: number) => data(api.post<CampusAdminAccount[]>(`${admins(id)}/${userId}/primary`, {})),
};
