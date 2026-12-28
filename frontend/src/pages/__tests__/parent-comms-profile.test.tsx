import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, configure, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ParentCommunication from "@/pages/parent/ParentCommunication";
import ParentProfile from "@/pages/parent/ParentProfile";
import { parentService } from "@/api/parent";
import { institutionApi } from "@/api/institutions";

vi.mock("@/components/layout/CampusWorkspaceShell", () => ({ CampusWorkspaceShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("@/api/institutions", () => ({ institutionApi: { list: vi.fn(), students: vi.fn(), resetStudentPassword: vi.fn(), createAccount: vi.fn() } }));
vi.mock("@/api/parent", () => ({
  parentService: {
    children: vi.fn(), notices: vi.fn(), acknowledgeNotice: vi.fn(), contacts: vi.fn(), ptmSlots: vi.fn(), bookPtm: vi.fn(), ptmBookings: vi.fn(),
    threads: vi.fn(), thread: vi.fn(), profile: vi.fn(), saveProfile: vi.fn(), pickupPersons: vi.fn(), preferences: vi.fn(), savePreferences: vi.fn(),
  },
}));

configure({ asyncUtilTimeout: 10_000 }); // the first render is slow when the whole suite runs at once

const kid = {
  student_id: 11, name: "Asha Kumar", institution_id: 4, institution_name: "Riverdale", suspended: false, batches: ["A"], program: "Grade 10",
  relation: "MOTHER", roll_no: "R-7", can_approve_gate_pass: true, mentor: { name: "Ms Rao", email: "rao@x.example" }, hosteller: true, rides_bus: false,
  modules: { notices: true },
};
const prefs = { absent_alert: true, low_attendance_alert: true, fee_due_reminder: true, gate_pass_request: true, bus_delay_alert: true, exam_result_published: true, channels: { in_app: true, email: true, sms: false } };

const mount = (page: React.ReactNode) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter>{page}</MemoryRouter>
  </QueryClientProvider>,
);
const openTab = (name: string) => fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });

beforeEach(() => {
  sessionStorage.clear();
  vi.mocked(parentService.children).mockResolvedValue([kid] as never);
  vi.mocked(institutionApi.list).mockResolvedValue([{ id: 4, name: "Riverdale", role: "parent" }] as never);
  vi.mocked(institutionApi.students).mockResolvedValue([{ member_id: 8, full_name: "Asha Kumar", email: "asha@camp.example", department: "" }] as never);
  vi.mocked(parentService.notices).mockResolvedValue([
    { id: 1, title: "Exam hall rules", body: "Bring your card.", category: "EXAM", priority: "NORMAL", pinned: false, published_at: "2026-12-01", attachment_url: null, acknowledged_at: null },
  ] as never);
  vi.mocked(parentService.contacts).mockResolvedValue([{ user_id: 5, name: "Ms Rao", role: "TEACHER", title: "Class Mentor" }] as never);
  vi.mocked(parentService.ptmSlots).mockResolvedValue([{ id: 3, teacher_id: 5, teacher_name: "Ms Rao", date: "2999-01-05", start_time: "10:00", end_time: "10:30", mode: "IN_PERSON", room_or_link: "Room 12", status: "AVAILABLE" }] as never);
  vi.mocked(parentService.ptmBookings).mockResolvedValue([]);
  vi.mocked(parentService.threads).mockResolvedValue([]);
  vi.mocked(parentService.pickupPersons).mockResolvedValue([]);
  vi.mocked(parentService.preferences).mockResolvedValue(prefs as never);
  vi.mocked(parentService.profile).mockResolvedValue({ full_name: "Meena Kumar", email: "m@x.example", phone: "9876543210", alternate_phone: "", address: "" });
});
afterEach(() => { cleanup(); vi.resetAllMocks(); });

describe("parent communication", () => {
  it("acknowledges a circular from its drawer", async () => {
    vi.mocked(parentService.acknowledgeNotice).mockResolvedValue({ notice_id: 1 });
    mount(<ParentCommunication />);
    fireEvent.click(await screen.findByText("Exam hall rules"));
    fireEvent.click(await screen.findByRole("button", { name: "Acknowledge Circular" }));
    await waitFor(() => expect(parentService.acknowledgeNotice).toHaveBeenCalledWith(11, 1, 4));
  });

  it("books a slot with the mentor and shows why when it was just taken", async () => {
    vi.mocked(parentService.bookPtm).mockRejectedValue({ response: { data: { detail: "That slot is no longer available." } } });
    mount(<ParentCommunication />);
    await screen.findByText("Exam hall rules");
    openTab("Parent-Teacher Meetings");
    fireEvent.change(await screen.findByLabelText("Teacher"), { target: { value: "5" } });
    fireEvent.click(await screen.findByLabelText(/Room 12/));
    fireEvent.click(screen.getByRole("button", { name: "Confirm booking" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(parentService.bookPtm).toHaveBeenCalledWith(11, 3, "", 4);
  });
});

describe("guardian profile", () => {
  it("shows the guardian, the child with mentor and badges, and saves a notification choice", async () => {
    vi.mocked(parentService.savePreferences).mockResolvedValue({ ...prefs, bus_delay_alert: false } as never);
    mount(<ParentProfile />);
    expect(await screen.findByDisplayValue("Meena Kumar")).toBeTruthy();
    expect(screen.getByText("Hostel")).toBeTruthy();
    expect(screen.queryByText("Transport")).toBeNull();
    expect(screen.getByRole("button", { name: "View Child Dashboard" })).toBeTruthy();
    fireEvent.click(await screen.findByLabelText("Bus Delay Alert"));
    await waitFor(() => expect(parentService.savePreferences).toHaveBeenCalledWith({ ...prefs, bus_delay_alert: false }));
  });
});

describe("guardian profile Camp IDs", () => {
  it("resets a child's password and offers only a student Camp ID to create", async () => {
    vi.mocked(institutionApi.resetStudentPassword).mockResolvedValue({ email: "asha@camp.example", temporary_password: "one-time-value" } as never);
    mount(<ParentProfile />);
    fireEvent.click(await screen.findByRole("button", { name: /Reset password/ }));
    expect((await screen.findByTestId("issued-password")).textContent).toContain("one-time-value");
    expect(institutionApi.resetStudentPassword).toHaveBeenCalledWith(4, 8);
    fireEvent.click(screen.getByRole("button", { name: "Create a Camp ID" }));
    const role = (await screen.findByLabelText("Role")) as HTMLSelectElement;
    expect([...role.options].map((o) => o.value)).toEqual(["student"]);
  });
});
