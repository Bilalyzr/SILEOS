import { afterEach, describe, expect, it, vi } from "vitest";
import { configure, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { useAuthStore } from "@/store/auth";

const api = vi.hoisted(() => ({
  applications: vi.fn(), application: vi.fn(), seatQuotas: vi.fn(), enrollments: vi.fn(), batches: vi.fn(), enroll: vi.fn(), programs: vi.fn(), intakes: vi.fn(),
  students: vi.fn(), staff: vi.fn(), staffRoles: vi.fn(), departments: vi.fn(), workload: vi.fn(), courses: vi.fn(), leaves: vi.fn(), academicYears: vi.fn(),
  addStaff: vi.fn(),
}));
vi.mock("@/api/campus-admin-domain", () => ({ campusAdmin: api }));
vi.mock("@/api/institutions", () => ({ institutionApi: { list: async () => [{ id: 5, name: "Demo" }], overview: async () => ({ institution: { name: "Demo" } }) } }));
vi.mock("@/components/layout/CampusWorkspaceShell", () => ({ CampusWorkspaceShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

import AdmissionsDesk from "../AdmissionsDesk";
import BatchesDesk from "../BatchesDesk";
import StaffDesk from "../StaffDesk";
import { AddStaffModal } from "../components/staff/AddStaffModal";

configure({ asyncUtilTimeout: 5000 }); // lazy chunks and a busy machine need more than the 1s default
const as = (role: string) => useAuthStore.setState({ user: { id: 1, role } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
const wrap = (node: React.ReactNode) => render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{node}</QueryClientProvider></MemoryRouter>);
const clean = () => expect(document.body.textContent ?? "").not.toMatch(/NaN|undefined|null/);
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const app = (id: number, stage: string, name: string) => ({ id, application_no: `A-${id}`, applicant_name: name, phone: "", email: `${name}@x.com`, program_id: 1, academic_year: "2026-27", entrance_score: null, documents: [], stage, fee_paid: false, created_student_id: null });
const detail = (over = {}) => ({ ...app(1, "OFFER_SENT", "Asha"), program: "B.Tech", offer_status: "accepted", internal_stage: "admitted", tuition_amount: 60000, version: 1, next_move: null, can_enroll: true, history: [], documents: [{ id: 9, label: "ID proof", kind: "id", required: true, status: "submitted", rejection_reason: "" }], ...over });

describe("/admissions/desk", () => {
  it("shows stage pills with counts, opens the drawer, and enrolls into a batch", async () => {
    as("camp_admin");
    api.applications.mockResolvedValue([app(1, "OFFER_SENT", "Asha"), app(2, "APPLIED", "Ravi"), app(3, "APPLIED", "Meena"), app(4, "REJECTED", "Zed")]);
    api.application.mockResolvedValue(detail());
    api.batches.mockResolvedValue([{ id: 7, name: "CSE-A", code: "CSE", academic_year: "2026-27", max_capacity: 60, current_strength: 56, status: "ACTIVE" }]);
    api.enroll.mockResolvedValue({ application: detail(), student_member_id: 3, roll_no: "CSE-057", user_id: 3, email: "Asha@x.com", temporary_password: "pw-123", batch: { id: 7, name: "CSE-A", current_strength: 57, max_capacity: 60 }, invoice: null });
    wrap(<AdmissionsDesk />);
    await waitFor(() => expect(screen.getByRole("tab", { name: /^All/ }).textContent).toContain("4")); // All counts every row, rejected included, so it matches the table
    expect(screen.getByRole("tab", { name: /^Applied/ }).textContent).toContain("2");
    expect(screen.getByRole("tab", { name: /^Offer Sent/ }).textContent).toContain("1");
    fireEvent.click(screen.getByRole("tab", { name: /^Applied/ }));
    expect(screen.queryByText("Asha")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: /^Offer Sent/ }));
    fireEvent.click(await screen.findByText("Asha"));
    fireEvent.click(await screen.findByRole("button", { name: "Enroll Student" }));
    await screen.findByRole("option", { name: /CSE-A/ });
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "7" } });
    expect(screen.getByText(/56 \/ 60 seats taken/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Confirm enrollment" }));
    await waitFor(() => expect(api.enroll).toHaveBeenCalledWith(5, 1, { batch_id: 7, admission_fee: 0 }));
    expect((await screen.findByTestId("enroll-result")).textContent).toContain("CSE-057");
    expect(screen.getByTestId("enroll-result").textContent).toContain("pw-123");
  });

  it("blocks enrollment into a full batch", async () => {
    as("camp_admin");
    api.applications.mockResolvedValue([app(1, "OFFER_SENT", "Asha")]);
    api.application.mockResolvedValue(detail());
    api.batches.mockResolvedValue([{ id: 7, name: "CSE-A", code: "", academic_year: "2026-27", max_capacity: 2, current_strength: 2, status: "ACTIVE" }]);
    wrap(<AdmissionsDesk />);
    fireEvent.click(await screen.findByText("Asha"));
    fireEvent.click(await screen.findByRole("button", { name: "Enroll Student" }));
    await screen.findByRole("option", { name: /CSE-A/ });
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "7" } });
    expect(screen.getByText(/batch is full/i)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Confirm enrollment" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("draws one seat card per program with tabular numbers, and zero-safe on none", async () => {
    as("camp_admin");
    api.applications.mockResolvedValue([]);
    api.seatQuotas.mockResolvedValue([{ program_id: 1, program: "B.Tech", code: "BT", capacity: 60, filled: 45, enrolled: 40, pending: 9, intakes: [] }, { program_id: 2, program: "MBA", code: "MB", capacity: 0, filled: 0, enrolled: 0, pending: 0, intakes: [] }]);
    wrap(<AdmissionsDesk />);
    fireEvent.mouseDown(await screen.findByRole("tab", { name: "Program Seat Quotas" }), { button: 0 });
    fireEvent.click(screen.getByRole("tab", { name: "Program Seat Quotas" }));
    const cards = await screen.findAllByTestId("quota-card");
    expect(cards).toHaveLength(2);
    expect(cards[0].textContent).toContain("15 seats left");
    expect(cards[0].querySelector(".tabular-nums")).toBeTruthy();
    clean();
  });
});

describe("/batches/desk", () => {
  it("shows seat strength as taken / capacity and the mentor's name", async () => {
    as("camp_admin");
    api.batches.mockResolvedValue([{ id: 1, code: "CSE", name: "CSE-A", program_id: 1, department_id: 2, academic_year: "2026-27", academic_year_id: null, max_capacity: 60, current_strength: 56, mentor_member_id: 8, status: "ACTIVE" }]);
    api.departments.mockResolvedValue([{ id: 2, code: "CS", name: "Computer Science", head_member_id: null, status: "ACTIVE" }]);
    api.programs.mockResolvedValue([{ id: 1, name: "B.Tech", code: "BT", level: "undergraduate", department: "", duration_months: 48, status: "active" }]);
    api.staff.mockResolvedValue([{ id: 8, name: "Dr. Iyer", member_role: "teacher" }]);
    wrap(<BatchesDesk />);
    expect((await screen.findByTestId("seat-strength")).textContent).toBe("56 / 60");
    expect(screen.getByText("Dr. Iyer")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Create Batch" })).toBeTruthy();
    clean();
  });
});

describe("/staff/desk", () => {
  it("shows live weekly hours against the cap and flags an overload", async () => {
    as("camp_admin");
    api.staff.mockResolvedValue([]);
    api.departments.mockResolvedValue([]);
    api.workload.mockResolvedValue([
      { member_id: 1, name: "Iyer", weekly_hours: 14.5, max_weekly_hours: 18, over_cap: false, periods: 16, batch_ids: [1], batches: ["CSE-A"], course_ids: [], courses: [] },
      { member_id: 2, name: "Rao", weekly_hours: 22, max_weekly_hours: 20, over_cap: true, periods: 24, batch_ids: [], batches: [], course_ids: [], courses: [] },
    ]);
    wrap(<StaffDesk />);
    fireEvent.mouseDown(await screen.findByRole("tab", { name: "Faculty Workload & Allocation" }), { button: 0 });
    fireEvent.click(screen.getByRole("tab", { name: "Faculty Workload & Allocation" }));
    const hours = await screen.findAllByTestId("weekly-hours");
    expect(hours.map((h) => h.textContent)).toEqual(["14.5 / 18", "22 / 20"]);
    expect(screen.getByText("Over cap")).toBeTruthy();
    clean();
  });

  it("never offers Superadmin when onboarding staff", async () => {
    as("camp_admin");
    api.staffRoles.mockResolvedValue(["manager", "teacher", "finance", "warden", "transport"]);
    api.departments.mockResolvedValue([]);
    wrap(<AddStaffModal institutionId={5} open onClose={() => {}} />);
    const role = (await screen.findAllByRole("combobox"))[0] as HTMLSelectElement;
    await waitFor(() => expect(role.options.length).toBe(5));
    const labels = Array.from(role.options).map((o) => o.textContent ?? "");
    expect(labels.join("|")).not.toMatch(/super/i);
    expect(labels).toContain("Teacher");
  });
});
