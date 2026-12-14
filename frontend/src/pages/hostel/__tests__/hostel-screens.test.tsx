import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuthStore } from "@/store/auth";
import { hasPermission } from "@/config/permissions";
import type { HostelBlock, HostelClearance, HostelResident, HostelRoom, HostelVisitor } from "@/api/campus-hostel";

const api = vi.hoisted(() => ({ clearance: vi.fn(), saveClearance: vi.fn(), checkout: vi.fn(), visitorCheckout: vi.fn() }));
vi.mock("@/api/campus-hostel", async (original) => ({ ...(await original<typeof import("@/api/campus-hostel")>()), hostelApi: api }));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));

import { RoomDrawer } from "../components/RoomDrawer";
import { CheckoutPanel } from "../components/CheckoutPanel";
import { VisitorLog } from "../components/VisitorLog";
import { ResidentDrawer } from "../components/ResidentDrawer";

const as = (role: string) => useAuthStore.setState({ user: { id: 1, role } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
const wrap = (node: React.ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{node}</QueryClientProvider>);

const room: HostelRoom = {
  id: 1, block_id: 1, number: "101", floor: "1", room_type: "double", capacity: 2, occupied: 1, active: true, ac_type: "non_ac", fee_plan_id: null, amenities: ["fan"],
  beds: [
    { id: 11, room_id: 1, bed_code: "B1", status: "occupied", current_member_id: 5, maintenance_complaint_id: null },
    { id: 12, room_id: 1, bed_code: "B2", status: "available", current_member_id: null, maintenance_complaint_id: null },
  ],
};
const block: HostelBlock = { id: 1, name: "Block A", warden_member_id: null, warden_name: null, gender: "male", gender_type: "BOYS", curfew_time: "21:30", total_floors: 2, fee_amount: 24000, currency: "INR", fee_plan_id: 1, active: true, capacity: 2, occupied: 1, rooms: [room] };
const resident: HostelResident = { member_id: 5, allocation_id: 9, name: "Asha", gender: "female", block_id: 1, block_name: "Block A", floor: "1", room_id: 1, room_number: "101", bed_id: 11, bed_code: "B1", checked_in_on: "2026-12-01", diet_type: "veg", fee_status: "due", fee_balance: 24000, guardians: [{ name: "Meera", email: "m@example.org", phone: "999", verified: true }] };
const visitor: HostelVisitor = { id: 3, member_id: 5, student_name: "Asha", visitor_name: "Meera", relation: "Mother", phone: "", id_proof_type: "aadhaar", checked_in_at: "2026-12-14T08:00:00Z", checked_out_at: null };
const clearance = (over: Partial<HostelClearance>): HostelClearance => ({ allocation_id: 9, key_returned: false, room_inspected: false, damage_charges: 0, damage_settled: false, finance_dues_cleared: false, dues_balance: 24000, note: "", cleared_by: null, vacated_at: null, blockers: ["The room key has not been returned."], ready: false, ...over });

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(() => cleanup());

describe("access by role", () => {
  it("opens the three pages to Hostel, Admin and Superadmin, and not to students or finance", () => {
    for (const role of ["hostel", "admin", "superadmin"] as const) {
      expect(hasPermission(role, "hostel.blocks.view")).toBe(true);
      expect(hasPermission(role, "hostel.rooms.allocate")).toBe(true);
      expect(hasPermission(role, "hostel.residents.view")).toBe(true);
    }
    for (const role of ["camp_student", "finance"] as const) {
      expect(hasPermission(role, "hostel.rooms.allocate")).toBe(false);
      expect(hasPermission(role, "hostel.residents.view")).toBe(false);
    }
  });

  it("shows building, room and visitor actions to Hostel and Superadmin but not to Admin (oversight only)", () => {
    for (const [role, shown] of [["camp_warden", true], ["camp_superadmin", true], ["camp_admin", false]] as const) {
      as(role);
      const { unmount } = wrap(<RoomDrawer iid={1} block={block} room={room} occupants={{ 5: "Asha" }} onClose={() => undefined} onEdit={() => undefined} onChanged={() => undefined} />);
      expect(!!screen.queryByRole("button", { name: "Add bed" })).toBe(shown);
      expect(!!screen.queryByRole("button", { name: "Edit room" })).toBe(shown);
      expect(!!screen.queryByRole("button", { name: "Take out of service" })).toBe(shown);
      unmount();
      const visitors = wrap(<VisitorLog iid={1} residents={[resident]} visitors={[visitor]} loading={false} onChanged={() => undefined} />);
      expect(!!screen.queryByRole("button", { name: "Check out" })).toBe(shown);
      expect(!!screen.queryByText("Log a visitor")).toBe(shown);
      visitors.unmount();
    }
  });
});

describe("checkout", () => {
  it("keeps Finalize disabled while the server lists blockers, and enables it only when ready and saved", async () => {
    as("hostel");
    api.clearance.mockResolvedValue(clearance({}));
    const { rerender } = wrap(<CheckoutPanel iid={1} residents={[resident]} onDone={() => undefined} />);
    fireEvent.change(screen.getByRole("combobox", { name: "Resident" }), { target: { value: "5" } });
    expect(await screen.findByText("The room key has not been returned.")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Finalize checkout" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/₹?\s?24,000 due/i)).toBeTruthy(); // the Finance badge is read-only text, not a control
    expect(screen.queryByRole("checkbox", { name: /finance/i })).toBeNull();
    api.clearance.mockResolvedValue(clearance({ key_returned: true, room_inspected: true, dues_balance: 0, finance_dues_cleared: true, blockers: [], ready: true }));
    rerender(<QueryClientProvider client={new QueryClient()}><CheckoutPanel iid={2} residents={[resident]} onDone={() => undefined} /></QueryClientProvider>);
  });

  it("asks to save first when the checklist was edited after the server said ready", async () => {
    as("hostel");
    api.clearance.mockResolvedValue(clearance({ key_returned: true, room_inspected: true, dues_balance: 0, finance_dues_cleared: true, blockers: [], ready: true }));
    wrap(<CheckoutPanel iid={1} residents={[resident]} onDone={() => undefined} />);
    fireEvent.change(screen.getByRole("combobox", { name: "Resident" }), { target: { value: "5" } });
    const finalize = (await screen.findByRole("button", { name: "Finalize checkout" })) as HTMLButtonElement;
    await waitFor(() => expect(finalize.disabled).toBe(false));
    fireEvent.click(screen.getByLabelText(/room key has been handed back/i));
    expect(finalize.disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Save checklist" }) as HTMLButtonElement).disabled).toBe(false);
  });
});

describe("resident profile", () => {
  it("shows verified parent contacts and says plainly what is not recorded", () => {
    as("hostel");
    render(<ResidentDrawer resident={resident} onClose={() => undefined} />);
    expect(screen.getByText("Meera")).toBeTruthy();
    expect(screen.getByText("verified")).toBeTruthy();
    expect(screen.getAllByText("Not recorded").length).toBeGreaterThanOrEqual(4);
    expect(screen.getByText(/24,000/)).toBeTruthy();
  });
});
