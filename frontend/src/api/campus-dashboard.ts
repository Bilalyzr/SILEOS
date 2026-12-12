import { api } from "./axios";

export type PreviewRole = "finance" | "warden" | "transport";
export type DashboardRole = PreviewRole | "manager" | "teacher" | "student" | "parent";
export const PERIODS = [7, 30, 90, 365] as const;
export interface DashboardTile {
  key: string;
  label: string;
  value: string;
  detail: string;
  tone: "neutral" | "green" | "amber" | "red";
  /** 0 to 100: drawn as a gauge or progress bar. */
  progress?: number | null;
  /** A page of the campus, with its filters, relative to the campus address: "finance?age=over_60". */
  href?: string;
  /** Only with compare: the change since the previous period. `good` is null when nothing moved. */
  delta?: { value: number; text: string; good: boolean | null } | null;
}
/** One thing that needs doing now. The server sends at most three, and none that a tile already says. */
export interface DashboardAlert {
  key: string;
  tone: "amber" | "red";
  text: string;
  href: string;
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
  /** Only with compare: the period before, one value per point. */
  previous?: number[];
  total?: number;
  previous_total?: number;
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
  /** Present when the dashboard was asked for a custom range. */
  custom?: boolean;
  start?: string;
  end?: string;
  as_of: string;
  tiles: DashboardTile[];
  bars: DashboardBar[];
  trends?: DashboardTrend[];
  funnels?: DashboardFunnel[];
  tables: DashboardTable[];
  alerts?: DashboardAlert[];
  /** Guardians only: the linked students, and the one shown. */
  children?: { user_id: number; name: string }[];
  child?: number | null;
  empty?: string;
}

export interface DashboardQuery {
  role?: PreviewRole;
  days?: number;
  studentUserId?: number;
  compare?: boolean;
  /** A custom range, both ends YYYY-MM-DD. Replaces `days`. */
  start?: string;
  end?: string;
}

export const campusDashboardApi = {
  get: async (institutionId: number, query: DashboardQuery = {}) =>
    (
      await api.get<ServiceDashboard>(`/institutions/${institutionId}/dashboard`, {
        params: { role: query.role, days: query.days, student_user_id: query.studentUserId, compare: query.compare || undefined, start: query.start, end: query.end },
      })
    ).data,
};
