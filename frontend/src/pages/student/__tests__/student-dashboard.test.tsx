import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { useAuthStore } from "@/store/auth";

const get = vi.hoisted(() => vi.fn());
vi.mock("@/api/axios", () => ({ api: { get } }));
vi.mock("@/api/institutions", () => ({
  institutionApi: { list: async () => [{ id: 5, name: "Demo Campus" }], overview: async () => ({ institution: { name: "Demo Campus" } }) },
}));
vi.mock("@/components/layout/CampusWorkspaceShell", () => ({ CampusWorkspaceShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

import { StudentDashboard } from "../components/dashboard/StudentDashboard";
import { attendanceBars, blueprintKpis, kpisFrom, studentHref, termTrend } from "../components/dashboard/dashboard-helpers";

// Shapes returned by the live endpoints.
const today = {
  greeting: "Good morning", headline: "Here’s your clearest path through today.",
  metrics: [
    { key: "classes", label: "Today’s schedule", value: "2", detail: "Classes and events", tone: "orange" },
    { key: "attendance", label: "Attendance", value: "Pending", detail: "Today’s register", tone: "amber" },
    { key: "goals", label: "Active goals", value: "2", detail: "Your current priorities", tone: "blue" },
    { key: "updates", label: "Unread updates", value: "4", detail: "From your campus", tone: "amber" },
  ],
  actions: [{ id: "goal-14", kind: "goal", title: "Close the Discrete Mathematics gap", detail: "0% complete", priority: "high", status: "open", href: "/institutions/5/daily?view=goals", cta_label: "Continue goal" }],
  schedule: [{ id: 894, title: "End Semester Examination", kind: "exam", starts_at: "2026-12-18T03:30:00+00:00", location: "Hall B-102" }],
  notices: [{ id: 30, title: "College declared as holiday", detail: "due to heavy rain", tone: "new", href: "/institutions/5/daily?view=announcements" }],
  student: null,
};
const wire = (att: unknown, prog: unknown) => get.mockImplementation(async (url: string) => ({
  data: url.endsWith("/today") ? today : url.endsWith("/student/attendance") ? att : url.endsWith("/student/assignments") ? [] : url.endsWith("/fees/me") ? { assignments: [{ balance: 1500, paid_total: 500 }] } : prog,
}));
const mount = () => {
  useAuthStore.setState({ user: { id: 1, role: "camp_student", display_name: "Sona" } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
  render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><StudentDashboard /></QueryClientProvider></MemoryRouter>);
};
afterEach(() => cleanup());

describe("student dashboard", () => {
  it("renders the four KPI cards, actions and today's rows instead of a JSON dump", async () => {
    wire([{ course_name: "Discrete Mathematics", percentage: 72.5 }], { term_history: [{ termLabel: "Sem 1", sgpa: 8.1, percentage: 80, attendancePct: 90 }] });
    mount();
    await waitFor(() => expect(screen.getByText("Fee clearance")).toBeTruthy());
    expect(screen.getAllByTestId("kpi-card")).toHaveLength(4);
    for (const t of ["Overall attendance", "Current GPA / average", "Pending assignments", "Fee clearance"]) expect(screen.getByText(t)).toBeTruthy();
    expect(screen.getByText("₹1,500 due")).toBeTruthy();
    expect(screen.getByText("8.10 SGPA")).toBeTruthy();
    expect(screen.getByText("Close the Discrete Mathematics gap")).toBeTruthy();
    expect(screen.getByText("high")).toBeTruthy();
    expect(screen.getByText("College declared as holiday")).toBeTruthy();
    expect(screen.getByText("End Semester Examination")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Continue goal/ }).getAttribute("href")).toBe("/student/progress");
    expect(document.querySelectorAll(".h-\\[240px\\]").length).toBe(2);
    const text = document.body.textContent ?? "";
    expect(text).not.toMatch(/"role"|"generated_at"|NaN|undefined/);
  });
  it("shows clean empty states for the charts when there is no data yet", async () => {
    wire([], { term_history: [] });
    mount();
    await waitFor(() => expect(screen.getByText("No attendance has been recorded for you yet.")).toBeTruthy());
    expect(screen.getByText("No term results have been published yet.")).toBeTruthy();
  });
  it("shows a banner, not a blank page, when a call fails", async () => {
    get.mockRejectedValue({ response: { status: 500, data: { detail: "boom" } } });
    mount();
    expect((await screen.findAllByRole("alert")).length).toBeGreaterThan(0);
  });
});

describe("student dashboard helpers", () => {
  it("maps API data onto chart keys and portal links", () => {
    expect(kpisFrom(undefined)).toEqual([]);
    const k = blueprintKpis({});
    expect(k.map((x) => x.value)).toEqual(["0%", "—", "0", "Cleared"]);
    const full = blueprintKpis({ attendance: [{ course_name: "M", percentage: 70 }], assignments: [{ id: 1, title: "HW", due_at: "2026-12-20", submission: null }], fees: { assignments: [{ balance: 0 }] } });
    expect(full.map((x) => x.value)).toEqual(["70.0%", "—", "1", "Cleared"]);
    expect(full[0].deltaTone).toBe("bad");
    expect(kpisFrom([{ key: "a", label: "A", value: "", tone: "green" }])[0]).toMatchObject({ value: "0", deltaTone: "good" });
    expect(attendanceBars([{ course_name: "Mathematics", percentage: 80.04 }])).toEqual([{ label: "Mathematics", percentage: 80 }]);
    expect(termTrend({ term_history: [{ termLabel: "S1", sgpa: 0, percentage: 70, attendancePct: 0 }] })).toEqual([{ label: "S1", value: 70 }]);
    expect(studentHref("/institutions/5/daily?view=timetable", "/x")).toBe("/student/academics");
    expect(studentHref(undefined, "/student/progress")).toBe("/student/progress");
  });
});
