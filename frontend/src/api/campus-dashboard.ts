import { api } from "./axios";

export type PreviewRole = "finance" | "warden" | "transport";
export type DashboardRole = PreviewRole | "manager" | "teacher" | "student" | "parent";
export const PERIODS = [7, 30, 90, 365] as const;
export interface DashboardTile {
  key: string;
  label: string;
  value: string;
  detail: string;
  tone: "neutral" | "green" | "amber";
  /** 0 to 100: drawn as a gauge or progress bar. */
  progress?: number | null;
}
export interface DashboardBar {
  key: string;
  title: string;
  unit: string;
  items: { label: string; value: number; max: number | null; mine: boolean }[];
}
export interface DashboardTrend {
  key: string;
  title: string;
  unit: string;
  points: { label: string; value: number }[];
}
export interface DashboardFunnel {
  key: string;
  title: string;
  steps: { label: string; value: number }[];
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
  days: number;
  as_of: string;
  tiles: DashboardTile[];
  bars: DashboardBar[];
  trends?: DashboardTrend[];
  funnels?: DashboardFunnel[];
  tables: DashboardTable[];
  /** Guardians only: the linked students, and the one shown. */
  children?: { user_id: number; name: string }[];
  child?: number | null;
  empty?: string;
}

export interface DashboardQuery {
  role?: PreviewRole;
  days?: number;
  studentUserId?: number;
}

export const campusDashboardApi = {
  get: async (institutionId: number, query: DashboardQuery = {}) =>
    (
      await api.get<ServiceDashboard>(`/institutions/${institutionId}/dashboard`, {
        params: { role: query.role, days: query.days, student_user_id: query.studentUserId },
      })
    ).data,
};
