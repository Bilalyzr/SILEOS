import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuthStore } from "@/store/auth";
import { hasPermission } from "@/config/permissions";
import type { HostelPass, RollCall, RollCallEntry } from "@/api/campus-hostel";

const api = vi.hoisted(() => ({ gateOut: vi.fn(), gateIn: vi.fn(), markRollCall: vi.fn(), lockRollCall: vi.fn(), verifyGuardian: vi.fn(), approvePass: vi.fn(), rejectPass: vi.fn() }));
vi.mock("@/api/campus-hostel", async (original) => ({ ...(await original<typeof import("@/api/campus-hostel")>()), hostelApi: api }));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));

import { RollBoard } from "../components/RollBoard";
import { PassActions } from "../components/PassActions";
import { PassDecision } from "../components/PassDecision";
import { PassStatusBadge } from "../components/PassStatusBadge";

const as = (role: string) => useAuthStore.setState({ user: { id: 1, role } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
const wrap = (node: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>);
const entry = (id: number, over: Partial<RollCallEntry> = {}): RollCallEntry => ({ member_id: id, student_name: `Student ${id}`, room_number: "101", floor: "1", bed_code: "B1", expected_return_at: null, pass_id: null, status: null, remarks: "", auto: false, ...over });
const call = (entries: RollCallEntry[], locked = false): RollCall => ({ id: 7, block_id: 1, block_name: "Block A", call_date: "2026-12-14", session_type: "night_curfew", locked, locked_by: null, locked_at: null, entries, counts: {}, unmarked: 0 });
const pass = (over: Partial<HostelPass> = {}): HostelPass => ({ id: 5, member_id: 1, student_name: "Asha", kind: "day_outing", reason: "Family", destination: "Town", leaves_at: "2026-12-14T08:00:00Z", returns_at: "2026-12-14T14:00:00Z", status: "approved", is_overdue: false, guardian_verified: false, guardian_verified_at: null, actual_out_at: null, actual_in_at: null, approved_by: 2, decided_by: 2, decided_at: null, decision_note: "", returned_at: null, created_at: null, returned_late: false, ...over });

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => cleanup());

describe("roll call board", () => {
  const away = entry(3, { status: "on_leave", auto: true, expected_return_at: "2026-12-14T18:00:00Z", pass_id: 9 });

  it("pre-tags residents on a gate pass, offers no marks for them, and marks the rest present in one click", () => {
    as("camp_warden");
    wrap(<RollBoard iid={1} call={call([entry(1), entry(2), away])} floor="" onChanged={() => undefined} />);
    expect(screen.getByText(/On approved leave · back/)).toBeTruthy();
    expect(screen.getByText(/On approved leave · back/).getAttribute("title")).toMatch(/Expected back/);
    expect(screen.queryByRole("radiogroup", { name: "Status of Student 3" })).toBeNull();
    expect(screen.getByRole("button", { name: /Lock & submit session/ }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Mark all remaining present (2)" }));
    expect(screen.getByRole("button", { name: /Lock & submit session/ }).hasAttribute("disabled")).toBe(false);
    expect(screen.getByText(/Everyone is marked/)).toBeTruthy();
  });

  it("names the absent residents in the lock confirmation and saves before locking", async () => {
    as("camp_warden");
    api.markRollCall.mockResolvedValue(call([]));
    api.lockRollCall.mockResolvedValue({ ...call([]), counts: { absent: 1 } });
    wrap(<RollBoard iid={1} call={call([entry(1), entry(2)])} floor="" onChanged={() => undefined} />);
    fireEvent.click(within1("Status of Student 1", "Present"));
    fireEvent.click(within1("Status of Student 2", "Absent"));
    fireEvent.click(screen.getByRole("button", { name: /Lock & submit session/ }));
    expect(await screen.findByText(/absent without leave: Student 2/)).toBeTruthy();
    expect(screen.getByText(/Hostel Dashboard/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Lock & submit" }));
    await waitFor(() => expect(api.lockRollCall).toHaveBeenCalledWith(1, 7));
    expect(api.markRollCall).toHaveBeenCalledWith(1, 7, [{ member_id: 1, status: "present", remarks: "" }, { member_id: 2, status: "absent", remarks: "" }]);
  });

  it("is read-only for a locked session and for Admin, who can view but not mark", () => {
    as("camp_warden");
    const { unmount } = wrap(<RollBoard iid={1} call={call([entry(1, { status: "present" })], true)} floor="" onChanged={() => undefined} />);
    expect(screen.getByText(/locked and submitted/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Lock & submit session/ })).toBeNull();
    unmount();
    as("camp_admin");
    wrap(<RollBoard iid={1} call={call([entry(1)])} floor="" onChanged={() => undefined} />);
    expect(screen.queryByRole("button", { name: /Mark all remaining present/ })).toBeNull();
    expect(screen.getByText(/view this roll call but not mark/)).toBeTruthy();
  });
});

function within1(group: string, label: string) {
  const g = screen.getByRole("radiogroup", { name: group });
  return Array.from(g.querySelectorAll("button")).find((b) => b.textContent === label)!;
}

describe("gate pass controls", () => {
  it("shows OVERDUE in rose and flags a late return", () => {
    wrap(<PassStatusBadge pass={pass({ status: "overdue", is_overdue: true })} />);
    expect(screen.getByText("Overdue").className).toMatch(/rose/);
    cleanup();
    wrap(<PassStatusBadge pass={pass({ status: "checked_in", returned_late: true })} />);
    expect(screen.getByText("Returned late")).toBeTruthy();
  });

  it("checks a student out with one click, but not home leave before the guardian is verified", async () => {
    as("camp_warden");
    api.gateOut.mockResolvedValue(pass({ status: "checked_out", actual_out_at: "2026-12-14T08:05:00Z" }));
    const { unmount } = wrap(<PassActions iid={1} pass={pass({ kind: "home_leave" })} onChanged={() => undefined} />);
    expect(screen.getByRole("button", { name: "Mark checked out" }).hasAttribute("disabled")).toBe(true);
    unmount();
    wrap(<PassActions iid={1} pass={pass()} onChanged={() => undefined} />);
    fireEvent.click(screen.getByRole("button", { name: "Mark checked out" }));
    await waitFor(() => expect(api.gateOut).toHaveBeenCalledWith(1, 5));
  });

  it("offers check-in for a student who is out, overdue included", async () => {
    as("camp_warden");
    api.gateIn.mockResolvedValue(pass({ status: "checked_in", returned_late: true }));
    wrap(<PassActions iid={1} pass={pass({ status: "overdue", is_overdue: true })} onChanged={() => undefined} />);
    fireEvent.click(screen.getByRole("button", { name: "Mark checked in" }));
    await waitFor(() => expect(api.gateIn).toHaveBeenCalledWith(1, 5));
  });

  it("requires a reason to reject and shows decisions only to staff who may approve", async () => {
    as("camp_warden");
    api.rejectPass.mockResolvedValue(pass({ status: "rejected" }));
    wrap(<PassDecision iid={1} pass={pass({ status: "pending" })} onChanged={() => undefined} />);
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    const submit = screen.getByRole("button", { name: "Reject pass" });
    expect(submit.hasAttribute("disabled")).toBe(true);
    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: "Exam tomorrow" } });
    fireEvent.click(submit);
    await waitFor(() => expect(api.rejectPass).toHaveBeenCalledWith(1, 5, "Exam tomorrow"));
    cleanup();
    as("camp_finance");
    wrap(<PassDecision iid={1} pass={pass({ status: "pending" })} onChanged={() => undefined} />);
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  });
});

describe("access by role", () => {
  it("opens roll call and gate passes to Hostel, Admin and Superadmin; only Hostel and Superadmin can mark", () => {
    for (const role of ["hostel", "admin", "superadmin"] as const) {
      expect(hasPermission(role, "hostel.rollcall.view")).toBe(true);
      expect(hasPermission(role, "hostel.gatepass.view")).toBe(true);
      expect(hasPermission(role, "hostel.gatepass.approve")).toBe(true);
    }
    expect(hasPermission("hostel", "hostel.rollcall.mark")).toBe(true);
    expect(hasPermission("superadmin", "hostel.rollcall.mark")).toBe(true);
    expect(hasPermission("admin", "hostel.rollcall.mark")).toBe(false);
    expect(hasPermission("camp_student", "hostel.rollcall.view")).toBe(false);
  });
});
