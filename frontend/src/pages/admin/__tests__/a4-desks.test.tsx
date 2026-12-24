import { afterEach, describe, expect, it, vi } from "vitest";
import { configure, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { useAuthStore } from "@/store/auth";

const ops = vi.hoisted(() => ({
  approvalDetail: vi.fn(), oversight: vi.fn(), rooms: vi.fn(), saveRoom: vi.fn(), bookings: vi.fn(), books: vi.fn(), saveBook: vi.fn(), deleteBook: vi.fn(), loans: vi.fn(),
  issue: vi.fn(), returnBook: vi.fn(), notices: vi.fn(), publishNotice: vi.fn(), pinNotice: vi.fn(), unpublishNotice: vi.fn(), settings: vi.fn(), saveInstitution: vi.fn(),
  savePolicies: vi.fn(), grading: vi.fn(), saveGrading: vi.fn(), profile: vi.fn(), saveProfile: vi.fn(), staff: vi.fn(), students: vi.fn(), batches: vi.fn(),
}));
const domain = vi.hoisted(() => ({ approvals: vi.fn(), decide: vi.fn() }));
vi.mock("@/api/campus-admin-ops", () => ({ campusOps: ops }));
vi.mock("@/api/campus-admin-domain", () => ({ campusAdmin: domain }));
vi.mock("@/api/institutions", () => ({ institutionApi: { list: async () => [{ id: 5, name: "Demo" }], overview: async () => ({ institution: { name: "Demo" } }) } }));
vi.mock("@/components/layout/CampusWorkspaceShell", () => ({ CampusWorkspaceShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/dashboard/RoleLayouts", () => ({ AutoRoleLayout: ({ children }: { children: React.ReactNode }) => <div data-testid="lms-layout">{children}</div> }));
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

import ApprovalsDesk from "../ApprovalsDesk";
import ResourcesDesk from "../ResourcesDesk";
import SettingsDesk from "../SettingsDesk";
import { ProfileEntry } from "@/components/routing/profile-entry";

configure({ asyncUtilTimeout: 5000 }); // lazy chunks and a busy machine need more than the 1s default
const as = (role: string) => useAuthStore.setState({ user: { id: 1, role, display_name: "Asha Rao" } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
const wrap = (node: React.ReactNode, path = "/") => render(<MemoryRouter initialEntries={[path]}><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{node}</QueryClientProvider></MemoryRouter>);
const tab = async (name: RegExp) => fireEvent.mouseDown(await screen.findByRole("tab", { name }), { button: 0 });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const item = (kind: string, id: number, category: string, over = {}) => ({ key: `${kind}:${id}`, kind, id, title: `${kind} ${id}`, subtitle: "sub", requested_by: "Asha", requested_at: "2026-12-01T10:00:00Z", amount: 0, href: "", module: "Finance", category, high_value: false, ...over });
const inbox = { total: 5, counts: {}, expense_limit: 10000, items: [
  item("concession", 1, "finance", { amount: 900 }), item("refund", 2, "finance", { amount: 300 }), item("expense", 3, "expense", { amount: 20000, high_value: true }),
  item("expense", 4, "expense", { amount: 500 }), item("leave", 5, "leave", { module: "Faculty" }), item("facility_booking", 6, "facility", { module: "Resources" })] };

describe("/approvals/desk", () => {
  it("shows live category counts, filters, and rejects only with a remark", async () => {
    as("camp_admin");
    domain.approvals.mockResolvedValue(inbox);
    domain.decide.mockResolvedValue({ kind: "leave", id: 5, decision: "rejected" });
    ops.approvalDetail.mockResolvedValue({ item: inbox.items[4], facts: [{ label: "Days", value: "2" }], notes: "Family function", impact: "2 timetable slot(s) fall in these dates", conflict: null });
    wrap(<ApprovalsDesk />);
    await waitFor(() => expect(screen.getByRole("tab", { name: /^All Pending/ }).textContent).toContain("6"));
    expect(screen.getByRole("tab", { name: /^Finance Waivers & Refunds/ }).textContent).toContain("2");
    expect(screen.getByRole("tab", { name: /^High-Value Expenses/ }).textContent).toContain("1"); // the 500 expense is not high value
    expect(screen.getByRole("tab", { name: /^Faculty Leaves/ }).textContent).toContain("1");
    fireEvent.click(screen.getByRole("tab", { name: /^Faculty Leaves/ }));
    expect(screen.queryByText("concession 1")).toBeNull();
    fireEvent.click(await screen.findByText("leave 5"));
    expect((await screen.findByTestId("impact")).textContent).toContain("2 timetable slot");
    expect(screen.getByText("Family function")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Reject" }).at(-1)!);
    const confirm = await screen.findByRole("button", { name: "Reject", hidden: false });
    const buttons = screen.getAllByRole("button", { name: "Reject" });
    const modalReject = buttons.at(-1) as HTMLButtonElement;
    expect(modalReject.disabled).toBe(true); // a remark is mandatory
    expect(confirm).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Rejection remark"), { target: { value: "Clashes with exams" } });
    await waitFor(() => expect((screen.getAllByRole("button", { name: "Reject" }).at(-1) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getAllByRole("button", { name: "Reject" }).at(-1)!);
    await waitFor(() => expect(domain.decide).toHaveBeenCalledWith(5, "leave", 5, false, "Clashes with exams"));
  });

  it("approves after a confirmation", async () => {
    as("camp_admin");
    domain.approvals.mockResolvedValue(inbox);
    domain.decide.mockResolvedValue({ kind: "concession", id: 1, decision: "approved" });
    ops.approvalDetail.mockResolvedValue({ item: inbox.items[0], facts: [], notes: "", impact: "", conflict: null });
    wrap(<ApprovalsDesk />);
    fireEvent.click(await screen.findByText("concession 1"));
    fireEvent.click(screen.getAllByRole("button", { name: "Approve" }).at(-1)!);
    expect(domain.decide).not.toHaveBeenCalled(); // the confirm modal comes first
    fireEvent.click(await screen.findByRole("button", { name: "Approve", description: "" }).catch(() => screen.getAllByRole("button", { name: "Approve" }).at(-1)!));
    await waitFor(() => expect(domain.decide).toHaveBeenCalledWith(5, "concession", 1, true, ""));
  });

  it("shows the Finance, Hostel and Transport cards with their workspace links", async () => {
    as("camp_admin");
    domain.approvals.mockResolvedValue({ ...inbox, items: [] });
    ops.oversight.mockResolvedValue({ as_of: "2026-12-21", cards: [
      { key: "finance", title: "Finance", href: "/finance/dashboard", healthy: false, alerts: ["INR 5,000 overdue across 2 account(s)"], stats: [{ label: "Collected", value: "80%", tone: "neutral" }] },
      { key: "hostel", title: "Hostel", href: "/hostel/dashboard", healthy: true, alerts: [], stats: [] },
      { key: "transport", title: "Transport", href: "/transport/dashboard", healthy: false, alerts: ["1 vehicle document(s) expired"], stats: [] }] });
    wrap(<ApprovalsDesk />);
    await tab(/Department Oversight/);
    const fin = await screen.findByTestId("oversight-finance");
    expect(within(fin).getByText(/overdue across 2/)).toBeTruthy();
    expect(within(fin).getByRole("link", { name: /Open Workspace/ }).getAttribute("href")).toBe("/finance/dashboard");
    expect(within(screen.getByTestId("oversight-hostel")).getByRole("link", { name: /Open Workspace/ }).getAttribute("href")).toBe("/hostel/dashboard");
    expect(within(screen.getByTestId("oversight-transport")).getByRole("link", { name: /Open Workspace/ }).getAttribute("href")).toBe("/transport/dashboard");
  });
});

describe("/resources/desk", () => {
  it("flags a conflicting booking", async () => {
    as("camp_admin");
    ops.bookings.mockResolvedValue([{ id: 1, room_id: 2, room_name: "Seminar Hall", room_kind: "SEMINAR_HALL", member_id: 3, member_name: "Mrs Rao", starts_at: "2026-12-24T09:00:00Z", ends_at: "2026-12-24T11:00:00Z", purpose: "Guest lecture", status: "pending", decision_note: "", conflict: true }]);
    ops.rooms.mockResolvedValue([]);
    wrap(<ResourcesDesk />);
    expect((await screen.findByTestId("conflict-flag")).textContent).toContain("Overlaps");
    expect(screen.getByRole("button", { name: "Approve" })).toBeTruthy();
  });

  it("issues a book to a borrower and shows the fine on return", async () => {
    as("camp_admin");
    ops.books.mockResolvedValue([{ id: 1, isbn: "978", title: "Algorithms", author: "CLRS", category: "CS", total_copies: 2, available_copies: 1, shelf_code: "", on_loan: 1 }, { id: 2, isbn: "", title: "Out", author: "", category: "", total_copies: 1, available_copies: 0, shelf_code: "", on_loan: 1 }]);
    ops.students.mockResolvedValue([{ member_id: 21, name: "Asha", roll_no: "R1" }]);
    ops.staff.mockResolvedValue([{ id: 11, name: "Mrs Rao", member_role: "teacher" }]);
    ops.loans.mockResolvedValue([{ id: 9, book_id: 1, book_title: "Algorithms", borrower_member_id: 21, borrower: "Asha", borrower_role: "student", issued_at: "2026-12-01", due_on: "2026-12-08", returned_at: null, days_overdue: 13, fine_amount: 26, fine_invoiced: false, status: "OVERDUE" }]);
    ops.issue.mockResolvedValue({ due_on: "2027-01-04" });
    ops.returnBook.mockResolvedValue({ fine_amount: 26, fine_invoiced: true });
    wrap(<ResourcesDesk />);
    await tab(/Library Desk/);
    await screen.findByRole("option", { name: /Algorithms \(1 free\)/ });
    expect(screen.queryByRole("option", { name: /^Out/ })).toBeNull(); // no free copy, so it cannot be issued
    const form = screen.getByRole("form", { name: "Issue book" });
    const [bookSel, whoSel] = Array.from(form.querySelectorAll("select"));
    await within(form).findByRole("option", { name: /Asha · student/ });
    fireEvent.change(bookSel, { target: { value: "1" } });
    fireEvent.change(whoSel, { target: { value: "21" } });
    fireEvent.click(within(form).getByRole("button", { name: "Issue Book" }));
    await waitFor(() => expect(ops.issue).toHaveBeenCalledWith(5, { book_id: 1, borrower_member_id: 21, days: 14 }));
    expect((await screen.findByText(/Overdue 13d/)).textContent).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Return Book" }));
    await waitFor(() => expect(ops.returnBook).toHaveBeenCalledWith(5, 9));
  });

  it("publishes a notice to specific roles", async () => {
    as("camp_admin");
    ops.notices.mockResolvedValue([]);
    ops.publishNotice.mockResolvedValue({ id: 1 });
    wrap(<ResourcesDesk />);
    await tab(/Notices/);
    fireEvent.click(await screen.findByRole("button", { name: "Publish Notice" }));
    const dlg = await screen.findByRole("dialog");
    const publish = within(dlg).getByRole("button", { name: "Publish" }) as HTMLButtonElement;
    const title = within(dlg).getByLabelText(/^Title/), expires = within(dlg).getByLabelText(/Expires on/);
    fireEvent.change(title, { target: { value: "Fee reminder" } });
    fireEvent.change(dlg.querySelector("textarea") as HTMLTextAreaElement, { target: { value: "Pay by Friday" } });
    fireEvent.change(expires, { target: { value: "2027-01-10" } });
    const sel = Array.from(dlg.querySelectorAll("select"));
    fireEvent.change(sel[1], { target: { value: "URGENT" } });
    fireEvent.change(sel[2], { target: { value: "roles" } });
    expect(publish.disabled).toBe(true); // roles chosen but none picked
    fireEvent.click(within(dlg).getByRole("button", { name: "Students" }));
    await waitFor(() => expect(publish.disabled).toBe(false));
    fireEvent.click(publish);
    await waitFor(() => expect(ops.publishNotice).toHaveBeenCalled());
    const body = ops.publishNotice.mock.calls[0][1];
    expect(body).toMatchObject({ title: "Fee reminder", priority: "URGENT", target_roles: ["student"], target_batch_ids: [] });
    expect(body.expires_at).toContain("2027-01-10");
  });
});

describe("/administration/desk and /profile", () => {
  it("saves policies and previews the logo", async () => {
    as("camp_admin");
    const settings = { institution: { id: 5, name: "Demo College", code: "DEM", address: "", contact_phone: "", contact_email: "", logo_url: "https://x.test/l.png", timezone: "Asia/Kolkata", kind: "college" },
      policies: { academic_year: { id: 1, label: "2026-27", start_date: "2026-06-01", end_date: "2027-05-31" }, min_attendance_pct: 75, approval_expense_limit: 10000, editable: true } };
    ops.settings.mockResolvedValue(settings);
    ops.savePolicies.mockResolvedValue(settings.policies);
    wrap(<SettingsDesk />);
    expect((await screen.findByAltText("Institution logo")).getAttribute("src")).toBe("https://x.test/l.png");
    await tab(/Academic Policies/);
    const pct = await screen.findByLabelText(/Default attendance threshold/);
    expect((pct as HTMLInputElement).value).toBe("75");
    fireEvent.change(pct, { target: { value: "80" } });
    fireEvent.change(screen.getByLabelText(/High-value expense approval threshold/), { target: { value: "25000" } });
    fireEvent.click(screen.getByRole("button", { name: "Save policies" }));
    await waitFor(() => expect(ops.savePolicies).toHaveBeenCalledWith(5, { min_attendance_pct: 80, approval_expense_limit: 25000 }));
  });

  const profile = (over = {}) => ({ name: "Asha Rao", email: "asha@demo.edu", role: "admin", role_label: "Campus Admin", superadmin: false, jurisdiction: "Demo", institution: { id: 5, name: "Demo" }, phone: "", notifications: { email: true, push: false, digest: false }, ...over });
  const mountProfile = () => wrap(<Routes><Route path="/profile" element={<ProfileEntry><p>LMS profile</p></ProfileEntry>} /><Route path="*" element={<p>redirected away</p>} /></Routes>, "/profile");

  it("opens the campus admin profile at /profile with no redirect, for an admin", async () => {
    as("camp_admin");
    ops.profile.mockResolvedValue(profile());
    mountProfile();
    expect((await screen.findByTestId("role-badge")).textContent).toBe("Campus Admin");
    expect(screen.getByTestId("jurisdiction-badge").textContent).toBe("Demo");
    expect(screen.queryByText("redirected away")).toBeNull();
    expect(screen.queryByText("LMS profile")).toBeNull();
    expect(screen.getByRole("button", { name: "Update password" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeTruthy();
    expect(screen.getAllByRole("switch")).toHaveLength(3);
  });

  it("shows the Superadmin badge and no per-campus notification toggles", async () => {
    as("camp_superadmin");
    ops.profile.mockResolvedValue(profile({ role: "owner", role_label: "Superadmin", superadmin: true, jurisdiction: "All campuses", notifications: null }));
    mountProfile();
    expect((await screen.findByTestId("role-badge")).textContent).toBe("Superadmin");
    expect(screen.getByTestId("jurisdiction-badge").textContent).toBe("All campuses");
    expect(screen.queryAllByRole("switch")).toHaveLength(0);
    expect(screen.getByRole("link", { name: "System Audit Logs" })).toBeTruthy();
    expect(screen.getAllByText(/two-factor authentication/i).length).toBeGreaterThan(0);
  });

  it("leaves other roles on the shared account page", async () => {
    as("camp_student");
    mountProfile();
    expect(await screen.findByText("LMS profile")).toBeTruthy();
  });
});
