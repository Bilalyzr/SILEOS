import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const get = vi.hoisted(() => vi.fn());
const put = vi.hoisted(() => vi.fn());
const post = vi.hoisted(() => vi.fn());
vi.mock("@/api/axios", () => ({ api: { get, put, post, delete: vi.fn(), patch: vi.fn() } }));
vi.mock("@/pages/campus/workspace-helpers", () => ({ useWorkspace: () => ({ ws: { institutionId: 7 }, loading: false }) }));

import { TeacherExams } from "../components/exams/TeacherExams";
import { gradeFor, percentOf, summarize, validateMarks } from "../components/exams/marks-helpers";
import type { ExamPaper, MarkSheet } from "../components/exams/exams-types";

const PAPER: ExamPaper = {
  paper_id: 1, exam_id: 2, exam_name: "Mid Term", exam_kind: "internal", exam_status: "scheduled", batch_id: 3, batch_name: "CSE-A", subject: "Data Structures",
  max_marks: 100, pass_marks: 40, starts_at: "2099-01-10T09:00:00Z", duration_minutes: 90, room: "R-101", locked: false, locked_at: null, student_count: 2, marked_count: 0,
};
const sheetOf = (paper: Partial<ExamPaper> = {}, rows?: MarkSheet["rows"]): MarkSheet => ({
  paper: { ...PAPER, ...paper },
  rows: rows ?? [
    { member_id: 11, roll_number: "R1", name: "Asha", marks: null, absent: false, remarks: null },
    { member_id: 12, roll_number: "R2", name: "Bala", marks: null, absent: false, remarks: null },
  ],
});
const REEVAL = { id: 5, student_member_id: 11, student_name: "Asha", exam_name: "Mid Term", subject: "Data Structures", reason: "Totalling error", status: "PENDING", original_marks: 40, max_marks: 100, revised_marks: null, remark: null, requested_at: "2026-12-01T10:00:00Z" };

let sheet = sheetOf();
function mountApi() {
  get.mockImplementation(async (url: string) => {
    if (url.endsWith("/sheet")) return { data: sheet };
    if (url.endsWith("/exam-papers")) return { data: [PAPER] };
    if (url.endsWith("/invigilation")) return { data: [{ id: 1, exam_name: "Final", subject: "Maths", starts_at: "2099-02-01T09:00:00Z", duration_minutes: 120, hall: "Hall 4", reporting_at: "2099-02-01T08:15:00Z" }] };
    if (url.endsWith("/reevaluations")) return { data: [REEVAL] };
    return { data: [] };
  });
}
const mount = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><TeacherExams /></QueryClientProvider>);
async function openSheet() {
  mount();
  fireEvent.change(await screen.findByLabelText("Exam cycle"), { target: { value: "Mid Term" } });
  fireEvent.change(screen.getByLabelText("Course / Batch"), { target: { value: "1" } });
  await screen.findByLabelText("Marks for Asha");
}
const marks = (name: string, v: string) => fireEvent.change(screen.getByLabelText(`Marks for ${name}`), { target: { value: v } });
afterEach(() => { cleanup(); get.mockReset(); put.mockReset(); post.mockReset(); sheet = sheetOf(); });

describe("marks helpers", () => {
  it("computes percent and grade bands", () => {
    expect(percentOf(45, 50)).toBe(90);
    expect([90, 85, 70, 65, 50, 45, 39].map((p) => gradeFor(p, 40))).toEqual(["O", "A+", "A", "B+", "B", "C", "F"]);
    expect(gradeFor(35, 35)).toBe("C");
  });
  it("validates 0..max and summarises", () => {
    expect(validateMarks("101", 100).valid).toBe(false);
    expect(validateMarks("-1", 100).valid).toBe(false);
    expect(validateMarks("", 100).blank).toBe(true);
    expect(validateMarks("99.5", 100)).toMatchObject({ valid: true, value: 99.5 });
    const rows = sheetOf().rows;
    const s = summarize(rows, { 11: { marks: "80", absent: false, remarks: "" }, 12: { marks: "", absent: true, remarks: "" } }, 100);
    expect(s).toMatchObject({ marked: 1, absent: 1, blank: 0, average: 80 });
  });
});

describe("/teacher/exams marks entry", () => {
  it("blocks out-of-range marks on Save Draft without a PUT", async () => {
    mountApi(); await openSheet();
    marks("Asha", "101"); marks("Bala", "-1");
    fireEvent.click(screen.getByRole("button", { name: "Save Draft" }));
    expect((await screen.findAllByText(/Cannot exceed 100|negative/)).length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Marks for Asha").getAttribute("aria-invalid")).toBe("true");
    expect(put).not.toHaveBeenCalled();
  });

  it("Absent disables and clears the marks input, shows AB", async () => {
    mountApi(); await openSheet();
    marks("Asha", "50");
    const group = screen.getByRole("group", { name: "Attendance for Asha" });
    fireEvent.click(within(group).getByRole("button", { name: "Absent" }));
    const input = screen.getByLabelText("Marks for Asha") as HTMLInputElement;
    expect(input.disabled).toBe(true);
    expect(input.value).toBe("");
    expect(screen.getByText("AB")).toBeTruthy();
  });

  it("saves a draft with the full entry body", async () => {
    mountApi(); await openSheet();
    put.mockResolvedValue({ data: sheet });
    marks("Asha", "72"); fireEvent.change(screen.getByLabelText("Remark for Asha"), { target: { value: " good " } });
    fireEvent.click(within(screen.getByRole("group", { name: "Attendance for Bala" })).getByRole("button", { name: "Absent" }));
    expect(screen.getByText("72.0%")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save Draft" }));
    await waitFor(() => expect(put).toHaveBeenCalledWith("/institutions/7/teacher/exam-papers/1/sheet", {
      entries: [{ member_id: 11, marks: 72, absent: false, remarks: "good" }, { member_id: 12, marks: null, absent: true, remarks: "" }], submit: false,
    }));
  });

  it("disables Submit while a row is blank, confirms, locks and disables everything", async () => {
    mountApi(); await openSheet();
    const submit = screen.getByRole("button", { name: "Submit & Lock Marks" }) as HTMLButtonElement;
    marks("Asha", "80");
    expect(submit.disabled).toBe(true);
    marks("Bala", "60");
    expect(submit.disabled).toBe(false);
    put.mockResolvedValue({ data: sheetOf({ locked: true, locked_at: "2026-12-19T10:00:00Z" }, [
      { member_id: 11, roll_number: "R1", name: "Asha", marks: 80, absent: false, remarks: null }, { member_id: 12, roll_number: "R2", name: "Bala", marks: 60, absent: false, remarks: null }] ) });
    fireEvent.click(submit);
    expect(put).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Exam Controller/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Submit & Lock" }));
    await waitFor(() => expect(put).toHaveBeenCalledWith("/institutions/7/teacher/exam-papers/1/sheet", expect.objectContaining({ submit: true })));
    expect(await screen.findByText(/Locked on .* contact the Exam Controller to unlock/)).toBeTruthy();
    await waitFor(() => {
      for (const el of [...screen.getAllByRole("spinbutton"), ...screen.getAllByRole("textbox")]) expect((el as HTMLInputElement).disabled).toBe(true);
      for (const b of screen.getAllByRole("button", { name: /Present|Absent|Save Draft|Submit & Lock Marks/ })) expect((b as HTMLButtonElement).disabled).toBe(true);
    });
  });

  it("opens an already locked sheet read-only with the banner", async () => {
    sheet = sheetOf({ locked: true, locked_at: "2026-12-18T10:00:00Z" });
    mountApi(); await openSheet();
    expect(screen.getByText(/Locked on/)).toBeTruthy();
    expect((screen.getByLabelText("Marks for Asha") as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Save Draft" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("shows a published exam read-only", async () => {
    sheet = sheetOf({ exam_status: "published" });
    mountApi(); await openSheet();
    expect(screen.getByText(/published, so the sheet is read-only/)).toBeTruthy();
    expect((screen.getByLabelText("Remark for Asha") as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Submit & Lock Marks" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("/teacher/exams schedule and re-evaluation", () => {
  it("renders upcoming exams and the invigilation roster", async () => {
    mountApi(); mount();
    fireEvent.click(await screen.findByRole("tab", { name: /Exam Schedule/ }));
    expect(await screen.findByText("R-101")).toBeTruthy();
    expect(await screen.findByText("Hall 4")).toBeTruthy();
    expect(screen.getByText("Reporting Time")).toBeTruthy();
  });

  it("validates the review and posts revise / reject bodies", async () => {
    mountApi(); post.mockResolvedValue({ data: { ...REEVAL, status: "COMPLETED" } });
    mount();
    fireEvent.click(await screen.findByRole("tab", { name: "Re-evaluation Queue" }));
    fireEvent.click(await screen.findByRole("button", { name: /Review request from Asha/ }));
    const drawer = await screen.findByRole("dialog", { name: /Re-evaluation/ });
    fireEvent.click(within(drawer).getByRole("button", { name: "Save revised marks" }));
    expect(await within(drawer).findByText("Enter the revised marks")).toBeTruthy();
    expect(within(drawer).getByText("A verification remark is required")).toBeTruthy();
    expect(post).not.toHaveBeenCalled();
    fireEvent.change(within(drawer).getByLabelText(/Revised marks/), { target: { value: "101" } });
    fireEvent.click(within(drawer).getByRole("button", { name: "Save revised marks" }));
    expect(await within(drawer).findByText(/Cannot exceed 100/)).toBeTruthy();
    fireEvent.change(within(drawer).getByLabelText(/Revised marks/), { target: { value: "48.5" } });
    fireEvent.change(within(drawer).getByLabelText("Verification remark"), { target: { value: " Rechecked " } });
    fireEvent.click(within(drawer).getByRole("button", { name: "Save revised marks" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/institutions/7/teacher/reevaluations/5/review", { outcome: "revise", revised_marks: 48.5, remark: "Rechecked" }));

    fireEvent.click(await screen.findByRole("button", { name: /Review request from Asha/ }));
    const again = await screen.findByRole("dialog", { name: /Re-evaluation/ });
    fireEvent.change(within(again).getByLabelText("Verification remark"), { target: { value: "No error" } });
    fireEvent.click(within(again).getByRole("button", { name: "Reject request" }));
    await waitFor(() => expect(post).toHaveBeenLastCalledWith("/institutions/7/teacher/reevaluations/5/review", { outcome: "reject", remark: "No error" }));
  });
});
