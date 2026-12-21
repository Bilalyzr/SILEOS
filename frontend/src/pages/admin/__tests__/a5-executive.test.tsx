import { afterEach, describe, expect, it, vi } from "vitest";
import { configure, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { useAuthStore } from "@/store/auth";

const ops = vi.hoisted(() => ({ executive: vi.fn() }));
vi.mock("@/api/campus-admin-ops", () => ({ campusOps: ops }));
vi.mock("@/api/institutions", () => ({ institutionApi: { list: async () => [{ id: 5, name: "Demo" }], overview: async () => ({ institution: { name: "Demo" } }) } }));
vi.mock("@/components/layout/CampusWorkspaceShell", () => ({ CampusWorkspaceShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

import ExecutiveDashboard from "../ExecutiveDashboard";
import { kpiItems } from "../components/executive/KpiRow";
import { count, percent, rupees } from "../components/executive/format";

configure({ asyncUtilTimeout: 5000 }); // lazy chunks and a busy machine need more than the 1s default
const as = (role: string) => useAuthStore.setState({ user: { id: 1, role } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
const mount = () => render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ExecutiveDashboard /></QueryClientProvider></MemoryRouter>);
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const base = {
  as_of: "2026-12-21", days: 30, currency: "INR",
  kpis: { active_students: 1842, active_staff: 112, campus_attendance_pct: 89.4, fee_collection_rate: 78.4, total_collected: 14800000, pending_approvals: 14 },
  charts: { admissions_funnel: [], collection_trend: [], hostel_utilization: [], transport_utilization: [], attendance_trend: [{ label: "01 Dec", value: 88 }, { label: "02 Dec", value: 91 }] },
  overview: {
    period: "30d", window: { start: "2026-11-22", end: "2026-12-21", days: 30 }, academic_year: "2026-27", enrollment_yoy_pct: 6.4, attendance_floor: 75,
    registers_today: { batches_marked: 18, batches_total: 20 },
    monthly: [{ label: "Jul", collected: 900000, admissions: 40 }, { label: "Aug", collected: 1200000, admissions: 55 }],
    capacity: [{ key: "academic", label: "Academic seats", used: 1842, total: 2000, pct: 92.1 }, { key: "hostel", label: "Hostel beds", used: 300, total: 400, pct: 75 }, { key: "transport", label: "Transport seats", used: 100, total: 250, pct: 40 }],
  },
  top_approvals: Array.from({ length: 7 }, (_, i) => ({ key: `leave:${i}`, kind: "leave", id: i, title: `Leave ${i}`, subtitle: "", requested_by: "Mrs Rao", requested_at: null, amount: 0, href: "", module: "Faculty", category: "leave", high_value: false })),
  top_alerts: Array.from({ length: 6 }, (_, i) => ({ key: `a${i}`, tone: i % 2 ? "amber" : "red", text: `Alert ${i}`, href: "/finance/dues" })),
};
const empty = {
  as_of: "2026-12-21", days: 30, currency: "INR", kpis: { active_students: 0, active_staff: 0, campus_attendance_pct: 0, fee_collection_rate: 0, total_collected: 0, pending_approvals: 0 },
  charts: { admissions_funnel: [], collection_trend: [], hostel_utilization: [], transport_utilization: [], attendance_trend: [] },
  overview: { period: "30d", window: { start: "", end: "", days: 30 }, academic_year: null, enrollment_yoy_pct: null, attendance_floor: 75, registers_today: { batches_marked: 0, batches_total: 0 }, monthly: [], capacity: [] },
  top_approvals: [], top_alerts: [],
};

describe("safe formatters", () => {
  it("never print blank, NaN or undefined", () => {
    for (const bad of [undefined, null, NaN, Infinity, "x"]) {
      expect(count(bad)).toBe("0"); expect(percent(bad)).toBe("0%"); expect(rupees(bad)).toBe("₹0");
    }
    expect(rupees(14800000)).toBe("₹1.48 Cr"); expect(rupees(150000)).toBe("₹1.5 L"); expect(rupees(4200)).toBe("₹4,200"); expect(count(1842)).toBe("1,842"); expect(percent(78.4)).toBe("78.4%");
  });
  it("kpiItems always yields four cards, even with no data at all", () => {
    expect(kpiItems(undefined)).toHaveLength(4);
    expect(kpiItems(undefined).map((k) => k.value)).toEqual(["0 Students", "0%", "0%", "0 Items"]);
  });
});

describe("/executive/dashboard (3-band canvas)", () => {
  it("renders four formatted KPI cards, three 240px charts and two strips of at most five rows", async () => {
    as("camp_admin");
    ops.executive.mockResolvedValue(base);
    mount();
    await screen.findByText("1,842 Students");
    expect(screen.getAllByTestId("kpi-card")).toHaveLength(4);
    for (const t of ["Active Enrollment", "Campus Attendance", "Fee Collection Rate", "Pending Approvals", "89.4%", "78.4%", "14 Items", "₹1.48 Cr collected", "112 Staff • +6.4% YoY"]) expect(screen.getAllByText(t).length).toBeGreaterThan(0);
    expect(screen.getByText("Campus Operations")).toBeTruthy();
    expect(screen.getByText(/Academic Year 2026-27 • Live Campus Snapshot/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/NaN|undefined|null|\[object/);
    // Band 2: three chart frames, each a 240px canvas whose container is 240px tall
    expect(document.querySelectorAll(".h-\\[340px\\]").length).toBe(3);
    expect(document.querySelectorAll(".h-\\[240px\\]").length).toBe(3);
    const containers = Array.from(document.querySelectorAll<HTMLElement>(".recharts-responsive-container"));
    expect(containers).toHaveLength(3);
    for (const c of containers) expect(c.style.height).toBe("240px");
    for (const t of ["Monthly Fee Collection vs Admissions", "Campus Capacity & Utilization", "Campus Attendance Trend"]) expect(screen.getByText(t)).toBeTruthy();
    // Band 3: top five only, no tables
    const strips = screen.getAllByTestId("action-strip");
    expect(strips).toHaveLength(2);
    expect(within(strips[0]).getAllByRole("listitem")).toHaveLength(5);
    expect(within(strips[1]).getAllByRole("listitem")).toHaveLength(5);
    expect(within(strips[0]).getAllByText("Review →")).toHaveLength(5);
    expect(within(strips[0]).getByText("View all →").getAttribute("href")).toBe("/approvals/desk");
    expect(document.querySelector("table")).toBeNull();
    expect(document.querySelector("pre")).toBeNull();
    expect(document.querySelector("input[type=search], input[type=checkbox]")).toBeNull();
  });

  it("one primary CTA, and the period toggle asks the API for that period", async () => {
    as("camp_admin");
    ops.executive.mockResolvedValue(base);
    mount();
    await screen.findByText("1,842 Students");
    expect(screen.getByRole("link", { name: "Review Approvals" }).getAttribute("href")).toBe("/approvals/desk");
    expect(screen.getAllByRole("link", { name: /Review Approvals|New Admission/ })).toHaveLength(1);
    expect(ops.executive).toHaveBeenLastCalledWith(5, "30d");
    for (const [label, period] of [["Today", "today"], ["7D", "7d"], ["Term", "term"]] as const) {
      fireEvent.click(screen.getByRole("button", { name: label }));
      await waitFor(() => expect(ops.executive).toHaveBeenLastCalledWith(5, period));
    }
  });

  it("an empty campus shows zeros and quiet empty frames, never NaN or blanks", async () => {
    as("camp_admin");
    ops.executive.mockResolvedValue(empty);
    mount();
    await screen.findByText("0 Students");
    expect(screen.getAllByTestId("kpi-card")).toHaveLength(4);
    for (const t of ["0 Students", "0 Items", "₹0 collected"]) expect(screen.getAllByText(t).length).toBeGreaterThan(0);
    expect(screen.getAllByText("0%").length).toBe(2);
    expect(screen.getByText(/No active academic year • Live Campus Snapshot/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/NaN|undefined|null/);
    expect(screen.getByText("No fees or applications in the last six months yet.")).toBeTruthy();
    expect(screen.getByText("No seats, beds or routes set up yet.")).toBeTruthy();
    expect(screen.getByText("No attendance has been marked in this period.")).toBeTruthy();
    expect(document.querySelectorAll(".h-\\[240px\\]").length).toBe(3); // the frame keeps its size
    expect(screen.getByText("Nothing is waiting for your decision.")).toBeTruthy();
  });

  it("shows a visible error with Retry when the request fails", async () => {
    as("camp_admin");
    ops.executive.mockRejectedValue({ response: { status: 500, data: { detail: "boom" } } });
    mount();
    expect((await screen.findByRole("alert")).textContent).toContain("HTTP 500");
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
    expect(screen.getAllByTestId("kpi-card")).toHaveLength(4); // still four cards, all zeros
  });

  it("is refused to a teacher", async () => {
    as("camp_teacher");
    mount();
    expect(await screen.findByTestId("access-denied")).toBeTruthy();
    expect(ops.executive).not.toHaveBeenCalled();
  });
});
