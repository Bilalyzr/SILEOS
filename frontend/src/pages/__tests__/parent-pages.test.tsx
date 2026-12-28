import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ParentAcademics from "@/pages/parent/ParentAcademics";
import ParentExams from "@/pages/parent/ParentExams";
import { assignmentState } from "@/pages/parent/components/AssignmentsTable";
import { parentService } from "@/api/parent";

vi.mock("@/components/layout/CampusWorkspaceShell", () => ({ CampusWorkspaceShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("@/api/parent", () => ({ parentService: { children: vi.fn(), attendance: vi.fn(), examReadiness: vi.fn(), exams: vi.fn() } }));

const kid = (student_id: number, name: string, extra = {}) => ({
  student_id, name, institution_id: 4, institution_name: "Riverdale", suspended: false, batches: ["CSE-A"], roll_no: `R${student_id}`,
  modules: { exams: true }, ...extra,
});
const attendance = (percent: number) => ({ percent, recorded: true, present: percent, total: 100, absences_this_month: 0, below_75: 0, subjects: [], records: [] });

const mount = (page: React.ReactNode, url = "/") => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[url]}>{page}</MemoryRouter>
  </QueryClientProvider>,
);

beforeEach(() => {
  sessionStorage.clear();
  vi.mocked(parentService.children).mockResolvedValue([kid(11, "Asha"), kid(12, "Ravi")] as never);
});
afterEach(() => { cleanup(); vi.resetAllMocks(); });

describe("parent academics and exams", () => {
  it("never shows the previous child's figures after switching", async () => {
    let release: (v: never) => void = () => {};
    vi.mocked(parentService.attendance).mockImplementation((id: number) =>
      id === 11 ? Promise.resolve(attendance(91) as never) : new Promise((resolve) => { release = resolve; }));
    mount(<ParentAcademics />);
    expect(await screen.findByText("91%")).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox", { name: "Choose a child" }), { target: { value: "12-4" } });
    expect(screen.queryByText("91%")).toBeNull();
    expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
    release(attendance(62) as never);
    expect(await screen.findByText("62%")).toBeTruthy();
    expect(parentService.attendance).toHaveBeenLastCalledWith(12, 4);
    expect(sessionStorage.getItem("parent.child")).toBe("12-4");
  });

  it("ignores a child in the URL that is not linked", async () => {
    vi.mocked(parentService.attendance).mockResolvedValue(attendance(80) as never);
    mount(<ParentAcademics />, "/?child=999-4");
    expect(await screen.findByText("80%")).toBeTruthy();
    expect(parentService.attendance).toHaveBeenCalledWith(11, 4);
  });

  it("points a fee-blocked child to where fees are paid", async () => {
    vi.mocked(parentService.examReadiness).mockResolvedValue({ cycle: "Finals", attendance_pct: 88, attendance_cleared: true, finance_cleared: false, balance_due: 700, total_owed: 700, eligible: false, reasons: [] });
    vi.mocked(parentService.exams).mockResolvedValue([]);
    mount(<ParentExams />);
    expect((await screen.findByRole("link", { name: /Clear Pending Fees/ })).getAttribute("href")).toBe("/institutions");
  });

  it("says so when the campus has not switched exams on", async () => {
    vi.mocked(parentService.children).mockResolvedValue([kid(11, "Asha", { modules: { exams: false } })] as never);
    mount(<ParentExams />);
    expect(await screen.findByText(/has not switched this section on/)).toBeTruthy();
    expect(parentService.examReadiness).not.toHaveBeenCalled();
  });

  it("sorts assignments into the four states", () => {
    const base = { id: 1, title: "A", due_at: "2020-01-01T00:00:00Z", max_marks: 10 };
    const sub = (status: string, needs_revision = false) => ({ ...base, submission: { status, needs_revision, marks_obtained: null, faculty_feedback: null } });
    expect(assignmentState({ ...base, submission: null })).toBe("Overdue");
    expect(assignmentState({ ...base, due_at: "2999-01-01T00:00:00Z", submission: null })).toBe("Pending");
    expect(assignmentState(sub("LATE_SUBMITTED"))).toBe("Submitted");
    expect(assignmentState(sub("GRADED"))).toBe("Graded");
    expect(assignmentState(sub("GRADED", true))).toBe("Overdue");
  });
});
