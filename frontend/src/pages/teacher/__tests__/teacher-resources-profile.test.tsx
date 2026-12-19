import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

const get = vi.hoisted(() => vi.fn());
const post = vi.hoisted(() => vi.fn());
const patch = vi.hoisted(() => vi.fn());
const logout = vi.hoisted(() => vi.fn());
vi.mock("@/api/axios", () => ({ api: { get, post, patch, delete: vi.fn() } }));
vi.mock("@/pages/campus/workspace-helpers", () => ({ useWorkspace: () => ({ ws: { institutionId: 7 }, loading: false }) }));
vi.mock("@/store/auth", () => ({ useAuthStore: (sel: (s: { logout: () => void }) => unknown) => sel({ logout }) }));

import { TeacherResources } from "../components/resources/TeacherResources";
import { TeacherProfile } from "../components/profile/TeacherProfile";
import { buildWindow } from "../components/resources/resources-helpers";
import { validatePassword, validatePhone } from "../components/profile/profile-helpers";

const DAY = "2099-01-05";
const ROOMS = [
  { id: 1, name: "Physics Lab", kind: "LAB", capacity: 30, needs_approval: false, booked: [{ starts_at: "2099-01-05T04:30:00+00:00", ends_at: "2099-01-05T05:30:00+00:00", status: "approved" }] },
  { id: 2, name: "Hall A", kind: "SEMINAR_HALL", capacity: 200, needs_approval: true, booked: [] },
];
const LIBRARY = {
  loans: [
    { id: 1, book_title: "Algorithms", author: "CLRS", issued_at: "2026-11-01T00:00:00Z", due_at: "2026-11-15T00:00:00Z", overdue: true, days_overdue: 12 },
    { id: 2, book_title: "Networks", author: "Tanenbaum", issued_at: "2026-12-10T00:00:00Z", due_at: "2099-01-01T00:00:00Z", overdue: false, days_overdue: 0 },
  ],
  reservations: [],
};
const PROFILE = {
  member_id: 4, name: "Asha Rao", email: "asha@x.edu", role: "camp_teacher", department: "CSE", employee_id: "E-12", designation: "Professor", phone: "9999999999", office_hours: "Mon 2-4",
  notifications: { email: true, push: false, digest: false },
  workload: { course_count: 1, batch_count: 1, weekly_hours: 6, weekly_classes: 5, courses: [{ id: 1, title: "Data Structures", batch_name: "CSE-A" }] },
};
const SLOTS = [{ event_id: 31, title: "Data Structures", batch_name: "CSE-A", room: "R1", starts_at: "2099-01-05T04:00:00+00:00", ends_at: "2099-01-05T05:00:00+00:00", candidates: [{ member_id: 9, name: "Ravi Kumar" }] }];
const BALANCES = { balances: [
  { type_id: 1, code: "CL", name: "Casual", quota: 12, used: 2, remaining: 10 },
  { type_id: 2, code: "ML", name: "Medical", quota: 8, used: 0, remaining: 8 },
] };

let checkResult: { available: boolean; conflicts: { starts_at: string; ends_at: string; status: string }[] };
const handlers = (url: string, cfg?: { params?: Record<string, unknown> }) => {
  if (url.endsWith("/teacher/rooms/check")) return Promise.resolve({ data: checkResult });
  if (url.endsWith("/teacher/rooms")) return Promise.resolve({ data: cfg?.params?.kind ? ROOMS.filter((r) => r.kind === cfg.params!.kind) : ROOMS });
  if (url.endsWith("/room-bookings")) return Promise.resolve({ data: [] });
  if (url.endsWith("/library/catalog")) return Promise.resolve({ data: [{ book_title: "Compilers", author: "Aho" }] });
  if (url.endsWith("/library")) return Promise.resolve({ data: LIBRARY });
  if (url.endsWith("/teacher/profile")) return Promise.resolve({ data: PROFILE });
  if (url.endsWith("/leave/types")) return Promise.resolve({ data: { types: [{ id: 1, code: "CL", name: "Casual", annual_quota: 12 }] } });
  if (url.endsWith("/leave/balances")) return Promise.resolve({ data: BALANCES });
  if (url.endsWith("/teacher/leave/slots")) return Promise.resolve({ data: SLOTS });
  if (url.endsWith("/staff/leave")) return Promise.resolve({ data: [] });
  return Promise.reject(new Error(`unexpected GET ${url}`));
};

const wrap = (ui: React.ReactNode) => render(
  <MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider></MemoryRouter>,
);
beforeEach(() => { checkResult = { available: true, conflicts: [] }; get.mockImplementation(handlers); post.mockResolvedValue({ data: {} }); patch.mockResolvedValue({ data: PROFILE }); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("helpers", () => {
  it("validates booking windows", () => {
    const now = new Date("2099-01-05T00:00:00");
    expect(buildWindow(DAY, "10:00", "09:00", now).error).toMatch(/after/);
    expect(buildWindow(DAY, "08:00", "17:00", now).error).toMatch(/8 hours/);
    expect(buildWindow("2098-01-01", "10:00", "11:00", now).error).toMatch(/past/);
    expect(buildWindow(DAY, "10:00", "11:00", now).window).not.toBeNull();
  });
  it("validates phone and password", () => {
    expect(validatePhone("abc")).toBeTruthy();
    expect(validatePhone("+91 (98) 765-4321")).toBe("");
    expect(validatePassword({ current: "x", next: "Abcdef12", confirm: "Abcdef12" })).toEqual({});
    expect(validatePassword({ current: "x", next: "abcdefgh", confirm: "abcdefgh" }).next).toBeTruthy();
  });
});

async function openBooking() {
  wrap(<TeacherResources />);
  await screen.findByText("Physics Lab");
  fireEvent.click(screen.getByRole("button", { name: "Book Physics Lab" }));
  const dlg = await screen.findByRole("dialog");
  fireEvent.change(within(dlg).getByLabelText("Date"), { target: { value: DAY } });
  fireEvent.change(within(dlg).getByLabelText("Start time"), { target: { value: "10:00" } });
  fireEvent.change(within(dlg).getByLabelText("End time"), { target: { value: "11:00" } });
  fireEvent.change(within(dlg).getByLabelText("Purpose"), { target: { value: "Practical" } });
  return dlg;
}

describe("resources — bookings", () => {
  it("filters rooms by type", async () => {
    wrap(<TeacherResources />);
    await screen.findByText("Physics Lab");
    expect(screen.getByText("Hall A")).toBeTruthy();
    expect(screen.getByText("Needs approval")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Lab" }));
    await waitFor(() => expect(screen.queryByText("Hall A")).toBeNull());
    expect(await screen.findByText("Physics Lab")).toBeTruthy();
  });

  it("shows a conflict and disables Confirm", async () => {
    checkResult = { available: false, conflicts: [{ starts_at: "2099-01-05T04:30:00+00:00", ends_at: "2099-01-05T05:30:00+00:00", status: "approved" }] };
    const dlg = await openBooking();
    await within(dlg).findByText(/Slot is taken/);
    expect((within(dlg).getByRole("button", { name: "Confirm booking" }) as HTMLButtonElement).disabled).toBe(true);
    expect(get).toHaveBeenCalledWith(expect.stringContaining("/rooms/check"), expect.objectContaining({ params: expect.objectContaining({ room_id: 1 }) }));
  });

  it("posts the booking when the slot is free", async () => {
    const dlg = await openBooking();
    await within(dlg).findByText("Slot is free");
    const confirm = within(dlg).getByRole("button", { name: "Confirm booking" });
    await waitFor(() => expect((confirm as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(confirm);
    await waitFor(() => expect(post).toHaveBeenCalledWith("/institutions/7/teacher/room-bookings", {
      room_id: 1, starts_at: new Date(`${DAY}T10:00`).toISOString(), ends_at: new Date(`${DAY}T11:00`).toISOString(), purpose: "Practical",
    }));
  });

  it("shows the server message on a 409", async () => {
    post.mockRejectedValue({ response: { data: { detail: "Physics Lab is already booked for that time." } } });
    const dlg = await openBooking();
    await within(dlg).findByText("Slot is free");
    const confirm = within(dlg).getByRole("button", { name: "Confirm booking" });
    await waitFor(() => expect((confirm as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(confirm);
    expect(await within(dlg).findByText("Physics Lab is already booked for that time.")).toBeTruthy();
  });
});

describe("resources — library", () => {
  it("flags overdue loans and posts a reservation", async () => {
    wrap(<TeacherResources />);
    fireEvent.click(screen.getByRole("tab", { name: "Faculty Library" }));
    expect(await screen.findByText("Overdue by 12 days")).toBeTruthy();
    expect(screen.getByText("On time")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Book title"), { target: { value: "Compilers" } });
    fireEvent.change(screen.getByLabelText("Author (optional)"), { target: { value: "Aho" } });
    fireEvent.click(screen.getByRole("button", { name: "Reserve title" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/institutions/7/teacher/library/reservations", { book_title: "Compilers", author: "Aho", note: undefined }));
  });
});

describe("profile", () => {
  it("blocks a bad phone and saves a good one", async () => {
    wrap(<TeacherProfile />);
    const phone = await screen.findByLabelText("Phone");
    fireEvent.change(phone, { target: { value: "abc" } });
    fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(patch).not.toHaveBeenCalled();
    fireEvent.change(phone, { target: { value: "+91 98765 43210" } });
    fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    await waitFor(() => expect(patch).toHaveBeenCalledWith("/institutions/7/teacher/profile", { phone: "+91 98765 43210", office_hours: "Mon 2-4" }));
  });

  it("blocks mismatched passwords and posts the right body", async () => {
    wrap(<TeacherProfile />);
    fireEvent.change(await screen.findByLabelText("Current password"), { target: { value: "Old12345" } });
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "NewPass123" } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "Different1" } });
    fireEvent.click(screen.getByRole("button", { name: "Update password" }));
    expect(await screen.findByText("Passwords do not match")).toBeTruthy();
    expect(post).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "NewPass123" } });
    fireEvent.click(screen.getByRole("button", { name: "Update password" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/auth/change-password", { current_password: "Old12345", new_password: "NewPass123" }));
  });

  it("saves a notification toggle", async () => {
    wrap(<TeacherProfile />);
    fireEvent.click(await screen.findByRole("switch", { name: "Daily digest" }));
    await waitFor(() => expect(patch).toHaveBeenCalledWith("/institutions/7/teacher/profile", { notify_digest: true }));
  });

  it("signs out through the app logout", async () => {
    wrap(<TeacherProfile />);
    fireEvent.click(await screen.findByRole("button", { name: /Sign out/ }));
    expect(logout).toHaveBeenCalledTimes(1);
  });
});

describe("leave", () => {
  it("renders balance tiles and posts handovers for the chosen substitutes", async () => {
    wrap(<TeacherProfile />);
    fireEvent.click(await screen.findByRole("tab", { name: /My Leave/ }));
    const tiles = await screen.findByRole("list", { name: "Leave balances" });
    expect(within(tiles).getByText("Casual")).toBeTruthy();
    expect(within(tiles).getByText("Medical")).toBeTruthy();
    const apply = screen.getByRole("button", { name: "Apply Leave" });
    await waitFor(() => expect((apply as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(apply);
    const dlg = await screen.findByRole("dialog");
    fireEvent.change(within(dlg).getByLabelText("Leave type"), { target: { value: "1" } });
    fireEvent.change(within(dlg).getByLabelText("From"), { target: { value: DAY } });
    fireEvent.change(within(dlg).getByLabelText("To"), { target: { value: DAY } });
    fireEvent.change(within(dlg).getByLabelText("Reason"), { target: { value: "Conference" } });
    const select = await within(dlg).findByLabelText(/Substitute for Data Structures/);
    fireEvent.change(select, { target: { value: "9" } });
    fireEvent.click(within(dlg).getByRole("button", { name: "Submit leave request" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/institutions/7/teacher/leave", {
      type_id: 1, starts_on: DAY, ends_on: DAY, note: "Conference", handovers: [{ event_id: 31, member_id: 9 }],
    }));
    expect(get).toHaveBeenCalledWith("/institutions/7/teacher/leave/slots", { params: { starts_on: DAY, ends_on: DAY } });
  });
});
