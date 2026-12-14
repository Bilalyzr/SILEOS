import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { useAuthStore } from "@/store/auth";
import type { HostelComplaint, HostelDashboard, HostelMe, HostelPass } from "@/api/campus-hostel";

const api = vi.hoisted(() => ({ me: vi.fn(), passes: vi.fn(), approvePass: vi.fn(), gateIn: vi.fn(), complaints: vi.fn(), confirmComplaint: vi.fn(), reopenComplaint: vi.fn(), messMe: vi.fn(), requestRebate: vi.fn(), giveFeedback: vi.fn(), createPass: vi.fn(), raiseComplaint: vi.fn(), applicationBlocks: vi.fn(), myApplications: vi.fn(), apply: vi.fn(), withdrawApplication: vi.fn(), messRate: vi.fn(), setMessRate: vi.fn() }));
vi.mock("@/api/campus-hostel", async (original) => ({ ...(await original<typeof import("@/api/campus-hostel")>()), hostelApi: api }));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));

import { KpiStrip } from "@/components/analytics/DashboardCanvas";
import { PassQueueCard } from "../components/PassQueueCard";
import { TicketsStripCard } from "../components/TicketsStripCard";
import { StudentHostel } from "../student/StudentHostel";
import { creditText } from "../mess-helpers";
import { MessRateBar } from "../components/MessRateBar";
import { hasBeds, hasTrend, kpisFrom } from "../dashboard-helpers";
import { hasSlip, passSteps } from "../student/student-helpers";

const as = (role: string) => useAuthStore.setState({ user: { id: 1, role } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
const wrap = (node: React.ReactNode) => render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{node}</QueryClientProvider></MemoryRouter>);

const pass = (over: Partial<HostelPass> = {}): HostelPass => ({ id: 1, member_id: 5, student_name: "Asha", kind: "day_outing", reason: "Market", destination: "Town", leaves_at: "2026-12-14T10:00:00Z", returns_at: "2026-12-14T18:00:00Z", status: "pending", is_overdue: false, guardian_verified: false, guardian_verified_at: null, actual_out_at: null, actual_in_at: null, approved_by: null, decided_by: null, decided_at: null, decision_note: "", returned_at: null, created_at: null, returned_late: false, ...over });
const dash: HostelDashboard = {
  as_of: "2026-12-14", days: 7,
  occupancy: { occupied: 442, beds: 500, pct: 88.4, available: 50, maintenance: 8, reserved: 0 },
  roll_call: { present_pct: 96.2, present: 400, answerable: 416, unexcused: 4, sessions: 3 },
  outings: { out: 18, overdue: 2, pending: 1 },
  maintenance: { open: 9, urgent: 3 },
  blocks: [{ name: "Block A", occupied: 10, available: 2, maintenance: 1, reserved: 0 }],
  trend: [{ label: "14 Dec", roll_call_pct: 96, dinner_plates: 300 }],
  pass_queue: [{ ...pass({ id: 7, status: "overdue" }), queue: "overdue" }, { ...pass({ id: 8, student_name: "Ravi" }), queue: "pending" }],
  pass_queue_total: 2, tickets: [], tickets_total: 0,
};
const me = (resident: boolean): HostelMe => ({ resident, allocation: resident ? { id: 1, room_id: 2, room_number: "101", block_id: 1, block_name: "Block A", bed_id: 3, bed_code: "B1", member_id: 5, student_name: "Asha", fee_assignment_id: null, security_deposit: null, handover_items: [], status: "active", checked_in_on: "2026-12-01", checked_out_on: null } : null, details: resident ? { block_name: "Block A", floor: "1", room_type: "double", curfew_time: "21:30", warden: { name: "Ravi", email: "w@x.test" }, roommates: ["Meera"], fee_status: "due", fee_balance: 1200 } : null, passes: [] });
const ticket = (over: Partial<HostelComplaint> = {}): HostelComplaint => ({ id: 4, block_id: 1, block_name: "Block A", category: "plumbing", title: "Leaking tap", description: "", priority: "medium", room_id: 2, room_number: "101", bed_id: null, blocks_bed: false, raised_by: 5, raised_by_name: "Asha", assigned_to: null, assigned_to_name: null, status: "resolved", sla_due_at: "2026-12-20T10:00:00Z", sla_breached: false, resolved_at: null, resolution_note: "Washer replaced", created_at: "2026-12-10T10:00:00Z", ...over });

beforeEach(() => { vi.clearAllMocks(); api.passes.mockResolvedValue([]); api.complaints.mockResolvedValue([]); api.applicationBlocks.mockResolvedValue([{ id: 1, name: "Block A", gender_type: "COED" }]); api.myApplications.mockResolvedValue([]); });
afterEach(() => cleanup());

describe("hostel dashboard data", () => {
  it("makes exactly four KPIs from the real numbers", () => {
    const k = kpisFrom(dash);
    expect(k).toHaveLength(4);
    expect(k.map((x) => x.value)).toEqual(["88.4%", "96.2% Present", "18 Out", "9 Open"]);
    expect(k.map((x) => x.delta)).toEqual(["442 / 500 beds", "4 Unexcused", "2 Overdue", "3 Critical/SLA"]);
    wrap(<KpiStrip items={k} />);
    expect(screen.getByText("96.2% Present")).toBeTruthy();
  });
  it("says so instead of inventing numbers when nothing is recorded", () => {
    const empty = { ...dash, occupancy: { ...dash.occupancy, beds: 0, occupied: 0, pct: null }, roll_call: { ...dash.roll_call, present_pct: null, sessions: 0 }, trend: [{ label: "x", roll_call_pct: null, dinner_plates: 0 }] };
    expect(kpisFrom(empty)[0].value).toBe("—");
    expect(kpisFrom(empty)[1].delta).toBe("No roll call taken");
    expect(hasBeds(empty)).toBe(false);
    expect(hasTrend(empty)).toBe(false);
  });
});

describe("dashboard action cards", () => {
  it("offers Check in for an overdue return and Approve for a pending pass, to a warden", async () => {
    as("camp_warden");
    api.gateIn.mockResolvedValue(pass({ status: "checked_in" })); api.approvePass.mockResolvedValue(pass({ status: "approved" }));
    const changed = vi.fn();
    wrap(<PassQueueCard iid={1} rows={dash.pass_queue} onChanged={changed} />);
    fireEvent.click(screen.getByRole("button", { name: "Check in" }));
    await waitFor(() => expect(api.gateIn).toHaveBeenCalledWith(1, 7));
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(api.approvePass).toHaveBeenCalledWith(1, 8));
    expect(screen.getByRole("link", { name: "View all →" }).getAttribute("href")).toBe("/hostel/gate-passes");
  });
  it("shows no quick actions to a role that cannot approve passes", () => {
    as("camp_finance");
    wrap(<PassQueueCard iid={1} rows={dash.pass_queue} onChanged={() => undefined} />);
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  });
  it("lists at most five tickets and links to complaints", () => {
    const rows = Array.from({ length: 7 }, (_, i) => ({ id: i, title: `T${i}`, priority: "high" as const, status: "open" as const, sla_breached: i === 0, sla_due_at: "", block_name: "A", room_number: "1", category: "wifi" as const }));
    wrap(<TicketsStripCard rows={rows} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
    expect(screen.getByRole("link", { name: "View all →" }).getAttribute("href")).toBe("/hostel/complaints");
  });
});

describe("student hostel portal", () => {
  it("tells a student with no bed that they are a day scholar", async () => {
    as("camp_student");
    api.me.mockResolvedValue(me(false));
    wrap(<StudentHostel iid={1} />);
    expect(await screen.findByText("You are a day scholar")).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Gate passes" })).toBeNull();
  });
  it("shows a resident their room, warden, curfew, roommates and fee state", async () => {
    as("camp_student");
    api.me.mockResolvedValue(me(true));
    wrap(<StudentHostel iid={1} />);
    expect(await screen.findByText(/Block A · Room 101/)).toBeTruthy();
    expect(screen.getByText("21:30")).toBeTruthy();
    expect(screen.getByText("Meera")).toBeTruthy();
    expect(screen.getByText(/Ravi/)).toBeTruthy();
    expect(screen.getByText("Hostel fee due")).toBeTruthy();
  });
  it("lets a resident confirm a fix or say it is not fixed", async () => {
    as("camp_student");
    api.me.mockResolvedValue(me(true));
    api.complaints.mockResolvedValue([ticket()]);
    api.confirmComplaint.mockResolvedValue(ticket({ status: "closed" })); api.reopenComplaint.mockResolvedValue(ticket({ status: "in_progress" }));
    wrap(<StudentHostel iid={1} />);
    fireEvent.click(await screen.findByRole("tab", { name: "Complaints" }));
    fireEvent.click(await screen.findByRole("button", { name: "Yes, close it" }));
    await waitFor(() => expect(api.confirmComplaint).toHaveBeenCalledWith(1, 4));
    fireEvent.click(screen.getByRole("button", { name: "Not fixed" }));
    await waitFor(() => expect(api.reopenComplaint).toHaveBeenCalledWith(1, 4));
  });
  it("requests a gate pass and shows the tracker, with a pass to show once approved", async () => {
    as("camp_student");
    api.me.mockResolvedValue(me(true));
    api.passes.mockResolvedValue([pass({ id: 2, status: "approved" }), pass({ id: 3, status: "pending" })]);
    wrap(<StudentHostel iid={1} />);
    fireEvent.click(await screen.findByRole("tab", { name: "Gate passes" }));
    expect((await screen.findAllByRole("button", { name: "Show pass" }))).toHaveLength(1);
    expect(screen.getAllByLabelText("Approval progress")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Request gate pass" })).toBeTruthy();
  });
});

describe("pass tracker helpers", () => {
  it("walks requested, approved, out, back and stops at a rejection", () => {
    expect(passSteps(pass({ status: "pending" })).map((s) => s.state)).toEqual(["current", "todo", "todo", "todo"]);
    expect(passSteps(pass({ status: "approved" })).map((s) => s.state)).toEqual(["done", "current", "todo", "todo"]);
    expect(passSteps(pass({ status: "overdue" })).map((s) => s.state)).toEqual(["done", "done", "current", "todo"]);
    expect(passSteps(pass({ status: "checked_in" })).map((s) => s.state)).toEqual(["done", "done", "done", "done"]);
    expect(passSteps(pass({ status: "rejected" })).map((s) => s.label)).toEqual(["Requested", "Rejected"]);
    expect(hasSlip(pass({ status: "pending" }))).toBe(false);
    expect(hasSlip(pass({ status: "approved" }))).toBe(true);
  });
});

describe("apply for hostel", () => {
  it("sends an application with the chosen block, room type and reason", async () => {
    as("camp_student");
    api.me.mockResolvedValue(me(false));
    api.apply.mockResolvedValue({ id: 1 });
    wrap(<StudentHostel iid={1} />);
    await screen.findByRole("option", { name: /Block A/ });
    fireEvent.change(screen.getByLabelText("Preferred block"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Room type"), { target: { value: "single" } });
    fireEvent.change(screen.getByLabelText(/Why do you need/), { target: { value: "Long commute" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply for hostel" }));
    await waitFor(() => expect(api.apply).toHaveBeenCalledWith(1, { preferred_block_id: 1, room_type: "single", reason: "Long commute" }));
  });
  it("shows a waiting application with a withdraw button instead of the form", async () => {
    as("camp_student");
    api.me.mockResolvedValue(me(false));
    api.myApplications.mockResolvedValue([{ id: 9, status: "pending", preferred_block_name: "Block A", room_type: "any", reason: "x", created_at: "2026-12-10T10:00:00Z", decision_note: "" }]);
    api.withdrawApplication.mockResolvedValue({});
    wrap(<StudentHostel iid={1} />);
    fireEvent.click(await screen.findByRole("button", { name: "Withdraw application" }));
    await waitFor(() => expect(api.withdrawApplication).toHaveBeenCalledWith(1, 9));
    expect(screen.queryByRole("button", { name: "Apply for hostel" })).toBeNull();
  });
});

describe("rebate credit and the mess rate", () => {
  const rebate = (over: object) => ({ id: 1, member_id: 5, student_name: "A", from_date: "2026-12-20", to_date: "2026-12-25", reason: "", status: "approved", decided_by: 1, decided_at: null, decision_note: "", amount: 3000, credited: 3000, credit_status: "posted", ...over }) as never;
  it("words each credit outcome, and says nothing for a pending request", () => {
    expect(creditText(rebate({}))?.text).toContain("Credited");
    expect(creditText(rebate({ credited: 1000 }))?.text).toContain("all that was owed");
    expect(creditText(rebate({ credit_status: "no_account", credited: 0 }))?.text).toContain("No hostel fee account");
    expect(creditText(rebate({ credit_status: "nothing_due", credited: 0 }))?.text).toContain("Nothing was owed");
    expect(creditText(rebate({ status: "pending" }))).toBeNull();
  });
  it("lets an admin set the rate and shows the warden only the value", async () => {
    api.messRate.mockResolvedValue({ mess_rate_per_day: null }); api.setMessRate.mockResolvedValue({ mess_rate_per_day: 500 });
    as("camp_admin");
    wrap(<MessRateBar iid={1} />);
    expect(await screen.findByText("not set")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Set rate" }));
    fireEvent.change(screen.getByLabelText("Mess rate per day"), { target: { value: "500" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.setMessRate).toHaveBeenCalledWith(1, 500));
    cleanup(); as("camp_warden");
    wrap(<MessRateBar iid={1} />);
    await screen.findByText("not set");
    expect(screen.queryByRole("button", { name: "Set rate" })).toBeNull();
  });
});
