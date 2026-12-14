import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuthStore } from "@/store/auth";
import { hasPermission } from "@/config/permissions";
import type { HostelBlock, HostelComplaint, MessHeadcount } from "@/api/campus-hostel";

const api = vi.hoisted(() => ({ moveComplaint: vi.fn(), assignComplaint: vi.fn(), setComplaintBed: vi.fn(), headcount: vi.fn(), logGuestMeal: vi.fn(), bulkMealPlans: vi.fn(), approveRebate: vi.fn(), rejectRebate: vi.fn(), raiseComplaint: vi.fn(), blocks: vi.fn(), overview: vi.fn() }));
vi.mock("@/api/campus-hostel", async (original) => ({ ...(await original<typeof import("@/api/campus-hostel")>()), hostelApi: api }));
vi.mock("@/api/institutions", () => ({ institutionApi: { overview: api.overview } }));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));

import { HeadcountTab } from "../components/HeadcountTab";
import { TicketDrawer } from "../components/TicketDrawer";
import { ComplaintTable } from "../components/ComplaintTable";
import { PlanBulkBar } from "../components/PlanBulkBar";
import { tagsFromNote, formula, rebateDays, average } from "../mess-helpers";
import { NEXT } from "../complaint-helpers";

const as = (role: string) => useAuthStore.setState({ user: { id: 1, role } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
const wrap = (node: React.ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{node}</QueryClientProvider>);

const meal = (residents: number, guests: number) => ({ veg: 6, non_veg: 3, special: 1, residents, guests, total: residents + guests });
const hc: MessHeadcount = { day: "2026-12-14", basis: "checked_out", residents: 13, on_plan: 11, away: 1, no_plan: 2, meals: { breakfast: meal(10, 0), lunch: meal(10, 4), snacks: meal(10, 0), dinner: meal(10, 2) } };
const ticket = (over: Partial<HostelComplaint> = {}): HostelComplaint => ({ id: 4, block_id: 1, block_name: "Block A", category: "carpentry", title: "Door hinge", description: "Loose", priority: "high", room_id: 11, room_number: "101", bed_id: null, blocks_bed: false, raised_by: 2, raised_by_name: "Warden", assigned_to: null, assigned_to_name: null, status: "open", sla_due_at: "2026-12-15T10:00:00Z", sla_breached: false, resolved_at: null, resolution_note: "", created_at: null, ...over });
const block: HostelBlock = { id: 1, name: "Block A", warden_member_id: null, warden_name: null, gender: "male", gender_type: "BOYS", curfew_time: null, total_floors: 2, fee_amount: null, currency: "INR", fee_plan_id: null, active: true, capacity: 2, occupied: 1, rooms: [{ id: 11, block_id: 1, number: "101", floor: "1", room_type: "double", capacity: 2, occupied: 1, active: true, ac_type: "non_ac", fee_plan_id: null, amenities: [], beds: [{ id: 21, room_id: 11, bed_code: "B1", status: "occupied", current_member_id: 5, maintenance_complaint_id: null }, { id: 22, room_id: 11, bed_code: "B2", status: "available", current_member_id: null, maintenance_complaint_id: null }] }] };

beforeEach(() => { vi.clearAllMocks(); api.overview.mockResolvedValue({ members: [{ id: 9, user_id: 9, name: "Ravi", email: "", role: "warden", department: "", status: "active" }] }); api.blocks.mockResolvedValue([block]); });
afterEach(() => cleanup());

describe("mess helpers", () => {
  it("reconciles the formula: active − no plan − away = eating, plus guests = net", () => {
    const f = formula(hc, "lunch");
    expect(f.active - f.noPlan - f.away).toBe(f.eating);
    expect(f.eating + f.guests).toBe(f.net);
    expect(f.net).toBe(14);
  });
  it("turns a note into tags, and counts rebate days inclusively", () => {
    expect(tagsFromNote("Peanut allergy, , no onion ")).toEqual(["Peanut allergy", "no onion"]);
    expect(rebateDays("2026-12-01", "2026-12-07")).toBe(7);
    expect(average([4, 5])).toBe(4.5);
    expect(average([])).toBeNull();
  });
});

describe("kitchen headcount", () => {
  it("shows the arithmetic for each meal with the diet split and a guest-meal button for staff who manage the mess", async () => {
    as("camp_warden");
    api.headcount.mockResolvedValue(hc);
    wrap(<HeadcountTab iid={1} />);
    const lunch = await screen.findByRole("region", { name: "Lunch" });
    expect(within(lunch).getByLabelText("14 plates for Lunch")).toBeTruthy();
    expect(within(lunch).getByText("Out on a gate pass").nextSibling?.textContent).toBe("1");
    expect(within(lunch).getByText("Guest meals").nextSibling?.textContent).toBe("4");
    expect(within(lunch).getByText(/Veg/).textContent).toContain("6");
    expect(screen.getByRole("button", { name: "Add guest meal" })).toBeTruthy();
  });
  it("hides Add guest meal from Admin, who can view the mess but not manage it", async () => {
    as("camp_admin");
    api.headcount.mockResolvedValue(hc);
    wrap(<HeadcountTab iid={1} />);
    await screen.findByRole("region", { name: "Dinner" });
    expect(screen.queryByRole("button", { name: "Add guest meal" })).toBeNull();
  });
});

describe("bulk meal plans", () => {
  it("sends one request for everyone selected and keeps notes unless told otherwise", async () => {
    api.bulkMealPlans.mockResolvedValue([{}, {}]);
    wrap(<PlanBulkBar iid={1} selected={[5, 6]} onClear={() => undefined} onDone={() => undefined} />);
    fireEvent.change(screen.getByLabelText("Diet"), { target: { value: "special" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply to selected" }));
    await waitFor(() => expect(api.bulkMealPlans).toHaveBeenCalledWith(1, { member_ids: [5, 6], diet_type: "special", note: undefined }));
  });
});

describe("complaint lifecycle", () => {
  it("offers only the moves the server allows", () => {
    expect(NEXT.open).toEqual(["closed"]);
    expect(NEXT.in_progress).toEqual(["resolved"]);
    expect(NEXT.resolved).toEqual(["closed", "in_progress"]);
    expect(NEXT.closed).toEqual([]);
  });

  it("needs a resolution note before Mark resolved, then sends it", async () => {
    as("camp_warden");
    api.moveComplaint.mockResolvedValue(ticket({ status: "resolved" }));
    wrap(<TicketDrawer iid={1} complaint={ticket({ status: "in_progress", assigned_to: 9, assigned_to_name: "Ravi" })} blocks={[block]} onClose={() => undefined} onChanged={() => undefined} />);
    const resolve = screen.getByRole("button", { name: "Mark resolved" });
    expect(resolve.hasAttribute("disabled")).toBe(true);
    fireEvent.change(screen.getByLabelText(/Resolution notes/), { target: { value: "Hinge replaced" } });
    fireEvent.click(resolve);
    await waitFor(() => expect(api.moveComplaint).toHaveBeenCalledWith(1, 4, "resolved", "Hinge replaced"));
  });

  it("marks a free bed of the ticket's room under maintenance, and offers to return it afterwards", async () => {
    as("camp_warden");
    api.setComplaintBed.mockResolvedValue(ticket({ blocks_bed: true, bed_id: 22 }));
    const { unmount } = wrap(<TicketDrawer iid={1} complaint={ticket()} blocks={[block]} onClose={() => undefined} onChanged={() => undefined} />);
    expect(screen.queryByRole("option", { name: "B1" })).toBeNull(); // the occupied bed is not offered
    fireEvent.change(screen.getByLabelText("Affected bed"), { target: { value: "22" } });
    fireEvent.click(screen.getByRole("button", { name: "Mark under maintenance" }));
    await waitFor(() => expect(api.setComplaintBed).toHaveBeenCalledWith(1, 4, { blocks_bed: true, bed_id: 22 }));
    unmount();
    wrap(<TicketDrawer iid={1} complaint={ticket({ blocks_bed: true, bed_id: 22 })} blocks={[{ ...block, rooms: [{ ...block.rooms[0], beds: block.rooms[0].beds.map((b) => (b.id === 22 ? { ...b, status: "maintenance" as const } : b)) }] }]} onClose={() => undefined} onChanged={() => undefined} />);
    expect(screen.getByText(/under maintenance/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Return bed to service" })).toBeTruthy();
  });

  it("shows ticket controls to Hostel and Superadmin staff, and a rose SLA mark on breached tickets", () => {
    as("camp_warden");
    const { unmount } = wrap(<TicketDrawer iid={1} complaint={ticket({ sla_breached: true })} blocks={[block]} onClose={() => undefined} onChanged={() => undefined} />);
    expect(screen.getByText("SLA breached").className).toMatch(/rose/);
    expect(screen.getByRole("button", { name: "Assign" })).toBeTruthy();
    unmount();
    as("camp_student");
    wrap(<TicketDrawer iid={1} complaint={ticket()} blocks={[block]} onClose={() => undefined} onChanged={() => undefined} />);
    expect(screen.queryByRole("button", { name: "Assign" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Close ticket" })).toBeNull();
  });

  it("filters by every category, including older ones, and by block", () => {
    wrap(<ComplaintTable rows={[ticket(), ticket({ id: 5, title: "Old food ticket", category: "food", block_id: null, block_name: null, room_id: null, room_number: null })]} blocks={[block]} loading={false} onOpen={() => undefined} />);
    expect(screen.getByText("Door hinge")).toBeTruthy();
    expect(screen.getByText("Old food ticket")).toBeTruthy();
    const category = screen.getByLabelText("Category") as HTMLSelectElement;
    expect(Array.from(category.options).map((o) => o.text)).toEqual(expect.arrayContaining(["Electrical", "Plumbing", "Carpentry", "Wi-Fi", "Housekeeping", "Security", "Discipline", "Food"]));
    fireEvent.change(category, { target: { value: "food" } });
    expect(screen.queryByText("Door hinge")).toBeNull();
    expect(screen.getByText("Old food ticket")).toBeTruthy();
  });
});

describe("access by role", () => {
  it("lets Hostel and Superadmin manage the mess and complaints; Admin manages complaints but only views the mess", () => {
    for (const role of ["hostel", "superadmin"] as const) {
      expect(hasPermission(role, "hostel.mess.manage")).toBe(true);
      expect(hasPermission(role, "hostel.complaints.manage")).toBe(true);
    }
    expect(hasPermission("admin", "hostel.mess.view")).toBe(true);
    expect(hasPermission("admin", "hostel.mess.manage")).toBe(false);
    expect(hasPermission("admin", "hostel.complaints.manage")).toBe(true);
    expect(hasPermission("camp_student", "hostel.complaints.manage")).toBe(false);
  });
});
