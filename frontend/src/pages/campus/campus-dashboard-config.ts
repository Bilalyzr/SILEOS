/** What each service role's dashboard shows, and the shape of the analytics it reads. */
import type { PermissionKey } from "@/config/permissions";
import type { DashAlert } from "./DashboardAlerts";

export type DashKey = "finance" | "hostel" | "transport" | "teacher" | "student";

export interface DashConfig {
  /** Role handed to the backend analytics endpoint ("" = the caller's own: owner/admin get the campus-wide view). */
  analyticsRole: string;
  /** The permission this dashboard requires (and the account holds). */
  permission: PermissionKey;
  title: string;
  subtitle: string;
  branch: string;
  /** KPI strip definition (tile-key fragments + display labels). */
  kpis: { match: string[]; label: string }[];
  /** Action strip: title + the workspace page it links to. */
  strip: { title: string; to: string };
}

export const CONFIG: Record<DashKey, DashConfig> = {
  finance: {
    analyticsRole: "finance",
    permission: "finance.reports.view",
    title: "Finance workspace",
    subtitle: "Fee collection, dues and payment operations for your campus.",
    branch: "finance",
    kpis: [
      { match: ["collected"], label: "Total collected" },
      { match: ["outstanding"], label: "Pending dues" },
      { match: ["receipts", "received"], label: "Today's collection" },
      { match: ["net_surplus"], label: "Net surplus" },
    ],
    strip: { title: "Top overdue accounts", to: "/finance/dues" },
  },
  hostel: {
    analyticsRole: "warden",
    permission: "hostel.blocks.view",
    title: "Hostel workspace",
    subtitle: "Occupancy, out-passes and resident operations.",
    branch: "hostel",
    kpis: [
      { match: ["occupancy", "blocks"], label: "Occupancy" },
      { match: ["passes"], label: "Passes" },
      { match: ["visitors"], label: "Visitors" },
      { match: ["rooms"], label: "Rooms" },
    ],
    strip: { title: "Pending gate passes", to: "/hostel/gate-passes" },
  },
  transport: {
    analyticsRole: "transport",
    permission: "transport.routes.view",
    title: "Transport workspace",
    subtitle: "Routes, boarding and fleet operations.",
    branch: "transport",
    kpis: [
      { match: ["routes"], label: "Routes" },
      { match: ["boarded", "boarding"], label: "Boarded today" },
      { match: ["without", "missing"], label: "Without boarding" },
      { match: ["students"], label: "Students" },
    ],
    strip: { title: "Routes without boarding today", to: "/transport/trip-logs" },
  },
  teacher: {
    analyticsRole: "teacher",
    permission: "courses.courses.view",
    title: "Teacher portal",
    subtitle: "Your teaching day: batches, attendance, grading and progress.",
    branch: "staff",
    kpis: [
      { match: ["classes", "sessions"], label: "Classes" },
      { match: ["attendance"], label: "Attendance" },
      { match: ["grading", "marks"], label: "Grading" },
      { match: ["students", "mentees"], label: "Students" },
    ],
    strip: { title: "Today's schedule", to: "/teacher/academics" },
  },
  student: {
    analyticsRole: "student",
    permission: "academics.timetable.view",
    title: "Student portal",
    subtitle: "Your day: classes, tasks, results and services.",
    branch: "batches",
    kpis: [
      { match: ["attendance"], label: "My attendance" },
      { match: ["tasks", "actions"], label: "Open tasks" },
      { match: ["exams"], label: "Upcoming exams" },
      { match: ["notices"], label: "New notices" },
    ],
    strip: { title: "Today's schedule", to: "/student/academics" },
  },
};

export const ROLE_TO_DASH: Record<string, DashKey> = {
  finance: "finance",
  hostel: "hostel",
  manager: "transport",
  camp_teacher: "teacher",
  teacher: "teacher",
  camp_student: "student",
  student: "student",
};

export interface Tile {
  key: string;
  label: string;
  value: string;
  detail?: string;
  tone?: string;
}
export interface Trend {
  key: string;
  title: string;
  unit?: string;
  points?: { label: string; value: number }[];
}
export interface Bar {
  key: string;
  title: string;
  items?: { label: string; value: number }[];
}
export interface QueueTable {
  key: string;
  title: string;
  columns: string[];
  rows: unknown[][];
  href?: string;
  empty?: string;
}
export interface Payload {
  tiles?: Tile[];
  trends?: Trend[];
  bars?: Bar[];
  tables?: QueueTable[];
  alerts?: DashAlert[];
}

/** Match a tile to its KPI slot by key fragments. */
export function pickTile(tiles: Tile[], match: string[]): Tile | null {
  for (const frag of match) {
    const tile = tiles.find((t) => t.key.toLowerCase().includes(frag));
    if (tile) return tile;
  }
  return null;
}

/** The analytics endpoint formats money as "INR 1,200"; screens show the rupee sign. */
export const rupeeSign = (text: string) => text.replace(/\bINR\s?/g, "₹");
