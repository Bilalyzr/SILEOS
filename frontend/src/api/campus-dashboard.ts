import { api } from "./axios";

export type DashboardRole = "finance" | "warden" | "transport";
export interface DashboardTile {
  key: string;
  label: string;
  value: string;
  detail: string;
  tone: "neutral" | "green" | "amber";
}
export interface DashboardBar {
  key: string;
  title: string;
  unit: string;
  items: { label: string; value: number; max: number | null; mine: boolean }[];
}
export interface DashboardTable {
  key: string;
  title: string;
  columns: string[];
  rows: string[][];
  href: string;
  empty: string;
}
export interface ServiceDashboard {
  role: DashboardRole;
  preview: boolean;
  as_of: string;
  tiles: DashboardTile[];
  bars: DashboardBar[];
  tables: DashboardTable[];
}

export const campusDashboardApi = {
  get: async (institutionId: number, role?: DashboardRole) =>
    (await api.get<ServiceDashboard>(`/institutions/${institutionId}/dashboard`, { params: { role } })).data,
};
