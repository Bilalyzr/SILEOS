import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, configure, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ParentPortalHome from "@/pages/parent/portal/ParentPortalHome";
import { parentService } from "@/api/parent";

configure({ asyncUtilTimeout: 10_000 }); // the first render is slow when the whole suite runs at once

const shell = vi.hoisted(() => ({ hidden: undefined as readonly string[] | undefined }));
vi.mock("@/components/layout/CampusWorkspaceShell", () => ({
  CampusWorkspaceShell: ({ children, hidden }: { children: React.ReactNode; hidden?: readonly string[] }) => { shell.hidden = hidden; return <>{children}</>; },
}));
// jsdom has no layout: record the height each chart container was asked for.
vi.mock("recharts", async (actual) => ({
  ...(await actual<typeof import("recharts")>()),
  ResponsiveContainer: ({ height }: { height: number | string }) => <div data-testid="chart" data-height={height} />,
}));
vi.mock("@/api/parent", () => ({ parentService: { dashboard: vi.fn(), children: vi.fn(), consent: vi.fn() } }));

const kid = (student_id: number, name: string, hostel = true) => ({
  student_id, name, institution_id: 4, institution_name: "Riverdale", suspended: false, batches: ["Grade 10 A"], modules: { hostel, transport: false },
});
const full = {
  children: [kid(11, "Asha")], selected_student_id: 11, institution_id: 4, academic_year: "2026-27",
  kpis: {
    attendance_percent: 88.2, attendance_recorded: true, latest_score: { value: 8.5, kind: "CGPA" }, pending_fee_balance: 14000, urgent_alerts: 1,
    today_status: "absent", score_delta: -0.25, fee_overdue: 4000, finance_enabled: true, can_pay_fees: true, action_needed: 2,
    actions: { gate_passes: 1, bus_delays: 0, unread_notices: 1 },
  },
  alerts: [], today: [], subject_attendance: [{ course_id: 1, course_name: "Physics", percentage: 70 }], term_performance: [{ term: "Term 1", cgpa: 8.5, sgpa: 8, percent: 0 }],
  pending_actions: [{ type: "GATE_PASS", title: "Gate pass needs your consent", detail: "home leave · Madurai", ref_id: 9 }],
  recent: [{ type: "ATTENDANCE", title: "Today's attendance", detail: "Absent", ref_id: 0 }],
};
const zero = {
  ...full,
  kpis: { attendance_percent: 0, attendance_recorded: false, latest_score: { value: 0, kind: "NONE" }, pending_fee_balance: 0, urgent_alerts: 0 },
  subject_attendance: [], term_performance: [], pending_actions: [], recent: [],
};

const mount = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter><ParentPortalHome /></MemoryRouter>
  </QueryClientProvider>,
);

beforeEach(() => {
  sessionStorage.clear();
  vi.mocked(parentService.children).mockResolvedValue([kid(11, "Asha")] as never);
});
afterEach(() => { cleanup(); vi.resetAllMocks(); });

describe("parent dashboard", () => {
  it("shows four formatted figures, two 240px charts and one primary action", async () => {
    vi.mocked(parentService.dashboard).mockResolvedValue(full as never);
    const { container } = mount();
    expect(await screen.findByText("Asha • Grade 10 A • 2026-27")).toBeTruthy();
    expect(screen.getAllByTestId("kpi-card")).toHaveLength(4);
    for (const text of ["88.2%", "Absent Today", "8.50 CGPA", "₹14,000 Due", "2 Action Needed", "-0.25 on the previous term"]) {
      expect(container.textContent).toContain(text);
    }
    expect(screen.getAllByTestId("chart").map((c) => c.getAttribute("data-height"))).toEqual(["240", "240"]);
    expect(screen.getByRole("link", { name: "Pay Pending Fees" }).getAttribute("href")).toBe("/parent/fees");
    expect(container.textContent).not.toMatch(/NaN|undefined|\{"/);
    expect(shell.hidden).toBeUndefined();
  });

  it("renders zeros cleanly for a new child and drops Hostel & Transport when neither is on", async () => {
    vi.mocked(parentService.children).mockResolvedValue([kid(11, "Asha", false)] as never);
    vi.mocked(parentService.dashboard).mockResolvedValue(zero as never);
    const { container } = mount();
    expect(await screen.findByText("Cleared")).toBeTruthy();
    expect(container.textContent).toContain("0%");
    expect(container.textContent).toContain("All clear");
    expect(container.textContent).toContain("Not marked today");
    expect(container.textContent).not.toMatch(/NaN|undefined/);
    expect(screen.getByText("No subject attendance yet.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Book PTM" }).getAttribute("href")).toBe("/parent/communication?tab=ptm");
    await waitFor(() => expect(shell.hidden).toEqual(["/parent/safety"]));
  });

  it("asks before recording consent and reloads for the chosen period", async () => {
    vi.mocked(parentService.dashboard).mockResolvedValue(full as never);
    vi.mocked(parentService.consent).mockResolvedValue({} as never);
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "Verify" }));
    expect(parentService.consent).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Verify & Approve" }));
    await waitFor(() => expect(parentService.consent).toHaveBeenCalledWith(11, 9, "VERIFIED", "", 4));
    fireEvent.click(screen.getByRole("button", { name: "This Week" }));
    await waitFor(() => expect(parentService.dashboard).toHaveBeenLastCalledWith(11, 4, "week"));
  });
});
