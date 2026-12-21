import { afterEach, describe, expect, it, vi } from "vitest";
import { configure, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { useAuthStore } from "@/store/auth";

const api = vi.hoisted(() => ({
  slots: vi.fn(), rooms: vi.fn(), checkSlot: vi.fn(), saveSlot: vi.fn(), deleteSlot: vi.fn(), publishTimetable: vi.fn(), courses: vi.fn(), syllabus: vi.fn(),
  attendance: vi.fn(), condonations: vi.fn(), grantCondonation: vi.fn(), revokeCondonation: vi.fn(), calendar: vi.fn(), batches: vi.fn(), staff: vi.fn(),
  departments: vi.fn(), students: vi.fn(), cycles: vi.fn(), moderation: vi.fn(), sheet: vi.fn(), approveSheet: vi.fn(), unlockSheet: vi.fn(), publishPreview: vi.fn(),
  publish: vi.fn(), reevals: vi.fn(), finalizeReeval: vi.fn(), schedule: vi.fn(), freeTeachers: vi.fn(), assign: vi.fn(),
}));
vi.mock("@/api/campus-admin-academics", () => ({ campusAcademics: api }));
vi.mock("@/api/institutions", () => ({ institutionApi: { list: async () => [{ id: 5, name: "Demo" }], overview: async () => ({ institution: { name: "Demo" } }) } }));
vi.mock("@/components/layout/CampusWorkspaceShell", () => ({ CampusWorkspaceShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

import AcademicsDesk from "../AcademicsDesk";
import ExamsDesk from "../ExamsDesk";

configure({ asyncUtilTimeout: 5000 }); // lazy chunks and a busy machine need more than the 1s default
const as = (role: string) => useAuthStore.setState({ user: { id: 1, role } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
const wrap = (node: React.ReactNode) => render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{node}</QueryClientProvider></MemoryRouter>);
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const slot = (over = {}) => ({ id: 1, batch_id: 7, course_id: 3, teacher_member_id: 11, room_no: "R101", day_of_week: 1, period_no: 1, start_time: "09:00", end_time: "09:50", status: "REGULAR", ...over });
const setupTimetable = () => {
  api.batches.mockResolvedValue([{ id: 7, name: "CSE-A", academic_year: "2026-27", status: "ACTIVE", current_strength: 30 }]);
  api.staff.mockResolvedValue([{ id: 11, name: "Mrs Rao", member_role: "teacher" }, { id: 12, name: "Mr Das", member_role: "teacher" }]);
  api.courses.mockResolvedValue([{ id: 3, code: "MA101", title: "Maths", credits: 4, department_id: null, total_units: 5 }]);
  api.rooms.mockResolvedValue(["R101"]);
  api.slots.mockResolvedValue([slot()]);
};

describe("/academics/desk", () => {
  it("blocks Save while the teacher is clashing and frees it when the clash clears", async () => {
    as("camp_admin"); setupTimetable();
    api.checkSlot.mockImplementation(async (_i: number, body: { teacher_member_id: number }) => body.teacher_member_id === 11
      ? { ok: false, clashes: [{ kind: "teacher", message: "Mrs Rao already teaches ECE-A on Mon period 2" }] } : { ok: true, clashes: [] });
    wrap(<AcademicsDesk />);
    await screen.findByRole("option", { name: /CSE-A/ });
    fireEvent.change(screen.getByDisplayValue("Select a batch"), { target: { value: "7" } });
    fireEvent.click(await screen.findByRole("button", { name: "Mon period 2" }));
    const modal = await screen.findByTestId("slot-modal");
    expect(modal.textContent).toContain("Choose a teacher");
    const [, teacher] = Array.from(modal.querySelectorAll("select"));
    fireEvent.change(teacher, { target: { value: "11" } });
    await waitFor(() => expect(screen.getByTestId("clash-feedback").textContent).toContain("already teaches ECE-A"));
    expect((screen.getByRole("button", { name: "Save slot" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(teacher, { target: { value: "12" } });
    await waitFor(() => expect(screen.getByTestId("clash-feedback").textContent).toContain("No clash"));
    await waitFor(() => expect((screen.getByRole("button", { name: "Save slot" }) as HTMLButtonElement).disabled).toBe(false));
  });

  it("lists students below the threshold and grants a condonation", async () => {
    as("camp_admin"); setupTimetable();
    api.attendance.mockResolvedValue({ threshold: 75, since: "2026-06-01", until: "2026-12-01", students: 2, below: 1, rows: [
      { member_id: 21, name: "Asha", roll_no: "R1", batch_id: 7, batch: "CSE-A", attended: 5, marked: 10, pct: 50, below: true, condoned: false },
      { member_id: 22, name: "Ravi", roll_no: "R2", batch_id: 7, batch: "CSE-A", attended: 9, marked: 10, pct: 90, below: false, condoned: false }] });
    api.condonations.mockResolvedValue([]);
    api.students.mockResolvedValue([{ member_id: 21, name: "Asha", roll_no: "R1" }]);
    api.cycles.mockResolvedValue([{ id: 4, name: "Mid Sem", status: "SCHEDULED" }]);
    api.grantCondonation.mockResolvedValue({ id: 1 });
    wrap(<AcademicsDesk />);
    fireEvent.mouseDown(await screen.findByRole("tab", { name: /Attendance/ }));
    expect((await screen.findByTestId("below-count")).textContent).toBe("1");
    expect(screen.getAllByRole("button", { name: "Grant condonation" })).toHaveLength(1); // only the student below 75%
    fireEvent.click(screen.getByRole("button", { name: "Grant condonation" }));
    await screen.findByRole("option", { name: /Mid Sem/ });
    const selects = Array.from(document.querySelectorAll("[role=dialog] select"));
    fireEvent.change(selects[1], { target: { value: "4" } });
    fireEvent.change(document.querySelector("[role=dialog] input") as HTMLInputElement, { target: { value: "Hospital certificate" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Grant condonation" }).at(-1)!);
    await waitFor(() => expect(api.grantCondonation).toHaveBeenCalledWith(5, { student_member_id: 21, exam_cycle_id: 4, reason_type: "MEDICAL", reason: "Hospital certificate" }));
  });
});

describe("/exams/desk", () => {
  const moderation = (approved: number) => ({ cycle: { id: 4, name: "Mid Sem", status: "MODERATION" }, approved, total: 2, all_approved: approved === 2,
    sheets: [{ paper_id: 1, course: "Maths", batch: "CSE-A", state: "APPROVED", students: 30, entered: 30, pass_pct: 90, average: 71.5 },
      { paper_id: 2, course: "Physics", batch: "CSE-A", state: approved === 2 ? "APPROVED" : "SUBMITTED_LOCKED", students: 30, entered: 30, pass_pct: 80, average: 60 }] });
  const cycles = [{ id: 4, name: "Mid Sem", status: "MODERATION", academic_year: "2026-27", term_label: "Sem 1", start_date: "2026-11-01", end_date: "2026-11-20" }];

  it("keeps Publish disabled until every sheet is approved, and shows the drawer stats", async () => {
    as("camp_admin");
    api.cycles.mockResolvedValue(cycles);
    api.moderation.mockResolvedValue(moderation(1));
    api.sheet.mockResolvedValue({ paper_id: 2, course: "Physics", exam: "Mid Sem · Physics", max_marks: 100, pass_marks: 40, state: "SUBMITTED_LOCKED", students: 30,
      stats: { entered: 30, present: 29, absent: 1, pass_pct: 80, average: 60, highest: 97, lowest: 12, distribution: Array.from({ length: 10 }, (_, i) => ({ label: `${i * 10}`, count: i })) } });
    wrap(<ExamsDesk />);
    fireEvent.mouseDown(await screen.findByRole("tab", { name: /Moderation/ }));
    expect((await screen.findByTestId("approved-count")).textContent).toContain("1 of 2");
    expect((screen.getByRole("button", { name: "Publish Exam Results" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(await screen.findByText("Physics"));
    expect((await screen.findByTestId("pass-pct")).textContent).toBe("80%");
    expect(screen.getByTestId("class-average").textContent).toContain("60");
    expect(screen.getByRole("button", { name: "Approve Sheet" })).toBeTruthy();
    const unlock = screen.getByRole("button", { name: "Unlock for Teacher Revision" }) as HTMLButtonElement;
    expect(unlock.disabled).toBe(true); // a remark is mandatory
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Q3 was mis-keyed" } });
    await waitFor(() => expect(unlock.disabled).toBe(false));
    api.unlockSheet.mockResolvedValue({ paper_id: 2, locked: false });
    fireEvent.click(unlock);
    await waitFor(() => expect(api.unlockSheet).toHaveBeenCalledWith(5, 2, "Q3 was mis-keyed"));
  });

  it("confirms with a summary, then publishes", async () => {
    as("camp_admin");
    api.cycles.mockResolvedValue(cycles);
    api.moderation.mockResolvedValue(moderation(2));
    api.publishPreview.mockResolvedValue({ cycle: cycles[0], sheets: 2, approved: 2, students: 30, withheld: 0, with_arrears: 3, blockers: [], can_publish: true });
    api.publish.mockResolvedValue({ results_published: 30 });
    wrap(<ExamsDesk />);
    fireEvent.mouseDown(await screen.findByRole("tab", { name: /Moderation/ }));
    const publish = await screen.findByRole("button", { name: "Publish Exam Results" });
    await waitFor(() => expect((publish as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(publish);
    expect((await screen.findByText(/SGPA and CGPA will be computed for 30 students/)).textContent).toContain("3 with arrears");
    fireEvent.click(screen.getByRole("button", { name: "Publish results" }));
    await waitFor(() => expect(api.publish).toHaveBeenCalledWith(5, 4));
  });

  it("cannot be opened by a teacher", async () => {
    as("camp_teacher");
    wrap(<ExamsDesk />);
    await waitFor(() => expect(screen.queryByRole("tab", { name: /Moderation/ })).toBeNull());
  });
});
