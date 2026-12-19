import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import * as React from "react";
import fs from "node:fs";
import path from "node:path";

const get = vi.hoisted(() => vi.fn());
vi.mock("@/api/axios", () => ({ api: { get, post: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));
vi.mock("@/pages/campus/workspace-helpers", () => ({ useWorkspace: () => ({ ws: { institutionId: 7, institutionName: "Sona" }, loading: false }) }));
vi.mock("@/components/layout/CampusWorkspaceShell", () => ({ CampusWorkspaceShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/auth/rbac/usePermission", () => ({ usePermission: () => ({ role: "camp_teacher", can: () => true }) }));
vi.mock("recharts", async (orig) => {
  const mod = await orig<typeof import("recharts")>();
  const Responsive = ({ children, height }: { children: React.ReactElement; height: number | string }) => (
    <div data-testid="responsive" data-height={String(height)}>{React.cloneElement(children, { width: 400, height: typeof height === "number" ? height : 240 })}</div>
  );
  return { ...mod, ResponsiveContainer: Responsive };
});

import { TeacherDashboard } from "../components/dashboard/TeacherDashboard";
import { teacherKpis } from "../components/dashboard/dashboard-helpers";
import type { TeacherDashboardData } from "../components/dashboard/dashboard-types";

const BANDS = ["90+", "75–89", "60–74", "40–59", "<40"];
const FULL: TeacherDashboardData = {
  period: "today", greeting: "Good morning", first_name: "Karthik", department: "CSE", term: "2026-27",
  kpis: { classes_today: 4, classes_marked: 2, classes_pending: 2, avg_attendance: 85, attendance_records: 120, pending_grading: 27, at_risk: 5, student_count: 60 },
  attendance_by_course: [{ label: "Data Structures", percent: 88, present: 88, total: 100 }, { label: "Algorithms", percent: 70, present: 70, total: 100 }],
  target: 75, score_distribution: BANDS.map((label, i) => ({ label, count: i + 1 })), scored_count: 15,
  schedule: [
    { id: 1, title: "Data Structures", batch_name: "CSE-A", room: "R1", starts_at: "2026-12-19T04:00:00Z", ends_at: "2026-12-19T05:00:00Z", state: "done", attendance_marked: true },
    { id: 2, title: "Algorithms", batch_name: "CSE-A", room: "R2", starts_at: "2026-12-19T05:00:00Z", ends_at: "2026-12-19T06:00:00Z", state: "now", attendance_marked: false },
    { id: 3, title: "Networks", batch_name: "CSE-B", room: "R3", starts_at: "2026-12-19T07:00:00Z", ends_at: "2026-12-19T08:00:00Z", state: "next", attendance_marked: false },
  ],
  queue: Array.from({ length: 7 }, (_, i) => ({ id: `grade-${i}`, kind: "grading" as const, title: `Grade: Lab ${i}`, detail: "3 submissions", href: "/teacher/courses", count: 3 })),
  queue_total: 7,
};
const EMPTY: TeacherDashboardData = {
  ...FULL, first_name: "", department: "", term: "", kpis: { classes_today: 0, classes_marked: 0, classes_pending: 0, avg_attendance: 0, attendance_records: 0, pending_grading: 0, at_risk: 0, student_count: 0 },
  attendance_by_course: [], score_distribution: BANDS.map((label) => ({ label, count: 0 })), scored_count: 0, schedule: [], queue: [], queue_total: 0,
};

const mount = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter><TeacherDashboard /></MemoryRouter>
  </QueryClientProvider>,
);
afterEach(() => { cleanup(); get.mockReset(); });

describe("teacher dashboard", () => {
  it("renders the four KPI cards with formatted values and no NaN or undefined", async () => {
    get.mockResolvedValue({ data: FULL });
    const { container } = mount();
    await screen.findByText("4 Sessions");
    expect(screen.getAllByTestId("kpi-card")).toHaveLength(4);
    for (const text of ["4 Sessions", "2 marked, 2 pending", "85%", "27 Submissions", "5 Students", "<75% att. or low score", "Good morning, Karthik", "CSE • 2026-27"]) expect(screen.getByText(text)).toBeTruthy();
    expect(container.textContent).not.toMatch(/NaN|undefined|\[object/);
  });

  it("shows zero cleanly and graceful empty states in the 240px frame", async () => {
    get.mockResolvedValue({ data: EMPTY });
    const { container } = mount();
    await screen.findByText("0 Sessions");
    for (const text of ["0%", "0 Submissions", "0 Students", "No attendance recorded for this period yet.", "Score bands appear once marks are entered.", "No classes scheduled for today.", "You're all caught up."]) expect(screen.getAllByText(new RegExp(text.replace(/[.*+?^${}()|[\]\\<]/g, "\\$&"))).length).toBeGreaterThan(0);
    expect(container.textContent).not.toMatch(/NaN|undefined/);
  });

  it("mounts both Recharts containers with an explicit height of 240", async () => {
    get.mockResolvedValue({ data: FULL });
    mount();
    await screen.findByText("Course-wise Attendance Overview");
    await waitFor(() => expect(screen.getAllByTestId("responsive")).toHaveLength(2));
    expect(screen.getAllByTestId("responsive").map((el) => el.getAttribute("data-height"))).toEqual(["240", "240"]);
    expect(screen.getByText("Assessment Score Distribution")).toBeTruthy();
  });

  it("lists today's classes with Now/Next badges and caps the queue at five rows", async () => {
    get.mockResolvedValue({ data: FULL });
    mount();
    await screen.findByText("Now");
    const schedule = screen.getByText("Today's Class Schedule").closest("[data-testid=action-strip]") as HTMLElement;
    expect(within(schedule).getByText("Now")).toBeTruthy();
    expect(within(schedule).getByText("Next")).toBeTruthy();
    expect(within(schedule).getAllByText("Mark Attendance →")).toHaveLength(2);      // the marked class has none
    const queue = screen.getByText("Pending Action Queue").closest("[data-testid=action-strip]") as HTMLElement;
    expect(within(queue).getAllByRole("listitem")).toHaveLength(5);
    expect(within(queue).getByText("View all 7 →")).toBeTruthy();
  });

  it("offers one primary CTA to /teacher/academics and re-queries when the period changes", async () => {
    get.mockResolvedValue({ data: FULL });
    mount();
    const cta = await screen.findByRole("link", { name: "Mark Attendance" });
    expect(cta.getAttribute("href")).toBe("/teacher/academics");
    fireEvent.click(screen.getByRole("button", { name: "This Term" }));
    await waitFor(() => expect(get).toHaveBeenCalledWith("/institutions/7/teacher/dashboard", { params: { period: "term" } }));
  });

  it("shows an explicit error with retry instead of a blank page", async () => {
    get.mockRejectedValue({ response: { status: 500, data: { detail: "boom" } } });
    mount();
    expect((await screen.findByRole("alert")).textContent).toMatch(/Could not load your dashboard \(HTTP 500\): boom/);
    expect(screen.getAllByTestId("kpi-card")).toHaveLength(4);
  });
});

describe("kpi derivation", () => {
  it("is safe for a missing payload", () => {
    const values = teacherKpis(undefined).map((k) => `${k.value} ${k.detail}`).join(" ");
    expect(values).not.toMatch(/NaN|undefined/);
    expect(teacherKpis(undefined).map((k) => k.value)).toEqual(["0 Sessions", "0%", "0 Submissions", "0 Students"]);
  });
});

describe("no raw JSON anywhere in teacher pages", () => {
  const walk = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name === "__tests__" ? [] : walk(path.join(dir, e.name))) : /\.(tsx?|ts)$/.test(e.name) ? [path.join(dir, e.name)] : []);
  it("has no JSON.stringify dumps in src/pages/teacher or TeacherPortalPages", () => {
    const root = path.resolve(__dirname, "../../..");
    const files = [...walk(path.join(root, "pages/teacher")), path.join(root, "pages/campus/TeacherPortalPages.tsx")];
    expect(files.length).toBeGreaterThan(30);
    expect(files.filter((f) => /JSON\.stringify|<pre[ >]/.test(fs.readFileSync(f, "utf8")))).toEqual([]);
  });
});
