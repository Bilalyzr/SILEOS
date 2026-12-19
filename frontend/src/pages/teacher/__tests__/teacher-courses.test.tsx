import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const get = vi.hoisted(() => vi.fn());
const post = vi.hoisted(() => vi.fn());
const del = vi.hoisted(() => vi.fn());
vi.mock("@/api/axios", () => ({ api: { get, post, delete: del, patch: vi.fn() } }));
vi.mock("@/pages/campus/workspace-helpers", () => ({ useWorkspace: () => ({ ws: { institutionId: 7 }, loading: false }) }));

import { TeacherCourses } from "../components/courses/TeacherCourses";
import { validateAssignment } from "../components/courses/AssignmentModal";
import { formatSyllabusProgress, needsGrading, nextUngraded, validateGrade } from "../components/courses/courses-helpers";
import type { StudentSubmission } from "../components/courses/courses-types";

const sub = (id: number, status: StudentSubmission["status"], extra: Partial<StudentSubmission> = {}): StudentSubmission => ({
  id, assignment_id: 1, student_id: id, student_name: `Student ${id}`, student_admission_no: "", submitted_at: status === "NOT_SUBMITTED" ? null : "2026-12-20T10:00:00Z",
  attachment_url: null, submission_note: "", status, marks_obtained: null, feedback: null, graded_at: null, graded_by: null, is_late: status === "LATE", ...extra,
});

describe("helpers", () => {
  it("formats syllabus progress and survives empty courses", () => {
    expect(formatSyllabusProgress({ syllabus_completed_units: 3, syllabus_total_units: 5 })).toBe("3 / 5 Units — 60%");
    expect(formatSyllabusProgress({ syllabus_completed_units: 0, syllabus_total_units: 0 })).toBe("0 / 0 Units — 0%");
  });
  it("validates grade bounds 0..max", () => {
    expect(validateGrade("", 20).valid).toBe(false);
    expect(validateGrade("-1", 20).error).toMatch(/negative/);
    expect(validateGrade("20.5", 20).error).toMatch(/exceed 20/);
    expect(validateGrade("abc", 20).valid).toBe(false);
    expect(validateGrade("17.5", 20)).toEqual({ valid: true, value: 17.5 });
    expect(validateGrade("0", 20).valid).toBe(true);
    expect(validateGrade("20", 20).valid).toBe(true);
  });
  it("finds the next ungraded submission and wraps round", () => {
    const rows = [sub(1, "GRADED"), sub(2, "SUBMITTED"), sub(3, "NOT_SUBMITTED"), sub(4, "LATE")];
    expect(rows.filter(needsGrading).map((r) => r.student_id)).toEqual([2, 4]);
    expect(nextUngraded(rows, 2)?.student_id).toBe(4);
    expect(nextUngraded(rows, 4)?.student_id).toBe(2);
    expect(nextUngraded(rows, null)?.student_id).toBe(2);
    expect(nextUngraded([sub(1, "GRADED")], 1)).toBeNull();
  });
  it("validates the assignment form", () => {
    const ok = { courseId: "1", title: "Lab", instructions: "", due: "2099-01-01T10:00", max: "20", late: false };
    expect(Object.values(validateAssignment(ok)).every((e) => e === "")).toBe(true);
    expect(validateAssignment({ ...ok, max: "0" }).max).toBeTruthy();
    expect(validateAssignment({ ...ok, max: "2.5" }).max).toBeTruthy();
    expect(validateAssignment({ ...ok, due: "2000-01-01T10:00" }).dueFuture).toBeTruthy();
    expect(validateAssignment({ ...ok, courseId: "", title: " " })).toMatchObject({ course: expect.any(String), title: expect.any(String) });
  });
});

const COURSE = { course_id: 1, course_code: "CS201", course_name: "Data Structures", batch_id: 3, batch_name: "CSE-A", enrolled_count: 42, syllabus_total_units: 5, syllabus_completed_units: 3, syllabus_pct: 60 };
const UNITS = [
  { id: 11, course_id: 1, unit_no: 1, title: "Arrays", topics: ["Lists", "Stacks"], is_completed: true, completed_at: "2026-12-01T09:00:00Z" },
  { id: 12, course_id: 1, unit_no: 2, title: "Trees", topics: [], is_completed: false, completed_at: null },
];
const MATERIAL = { id: 5, course_id: 1, unit_id: 11, unit_no: 1, title: "Arrays slides", material_type: "SLIDES", file_url: "https://x.example/s", uploaded_at: "2026-12-02T09:00:00Z", uploaded_by: 1, published: true };
const ASSIGNMENT = { id: 9, course_id: 1, batch_id: 3, course_name: "Data Structures", batch_name: "CSE-A", title: "Lab 1", instructions: "", due_at: "2099-01-01T10:00:00Z", max_marks: 20, allow_late: false, status: "PUBLISHED", submitted_count: 2, graded_count: 1, total_students: 3, created_by: 1, created_at: "" };
const SUBS = { assignment: ASSIGNMENT, submissions: [sub(1, "GRADED", { marks_obtained: 15 }), sub(2, "SUBMITTED"), sub(3, "SUBMITTED", { attachment_url: "https://x.example/a", submission_note: "my work" })] };

function mountApi() {
  get.mockImplementation(async (url: string) => {
    const data = url.endsWith("/courses") ? [COURSE] : url.endsWith("/syllabus-units") ? UNITS : url.endsWith("/materials") ? [MATERIAL]
      : url.endsWith("/submissions") ? SUBS : url.endsWith("/assignments") ? [ASSIGNMENT] : [];
    return { data };
  });
}
const mount = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><TeacherCourses /></QueryClientProvider>);
afterEach(() => { cleanup(); get.mockReset(); post.mockReset(); del.mockReset(); });

describe("/teacher/courses workspace", () => {
  it("shows course cards with syllabus progress and toggles a unit from the drawer", async () => {
    mountApi();
    post.mockResolvedValue({ data: { ...UNITS[1], is_completed: true } });
    mount();
    expect(await screen.findByText("3 / 5 Units — 60%")).toBeTruthy();
    expect(screen.getByText("CSE-A")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /open syllabus for cs201/i }));
    const list = await screen.findByRole("list", { name: "Syllabus units" });
    expect(within(list).getByText(/Unit 1: Arrays/)).toBeTruthy();
    expect(within(list).getByText("Stacks")).toBeTruthy();
    fireEvent.click(within(list).getByLabelText(/Unit 2 Trees completed/));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/institutions/7/teacher/syllabus-units/12/complete", { completed: true }));
  });

  it("filters and lists study materials and confirms before deleting", async () => {
    mountApi();
    del.mockResolvedValue({});
    mount();
    fireEvent.click(await screen.findByRole("tab", { name: "Study Materials" }));
    expect(await screen.findByText("Arrays slides")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Material type"), { target: { value: "PDF" } });
    await waitFor(() => expect(screen.queryByText("Arrays slides")).toBeNull());
    fireEvent.change(screen.getByLabelText("Material type"), { target: { value: "" } });
    fireEvent.click(await screen.findByRole("button", { name: "Delete Arrays slides" }));
    expect(del).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
    await waitFor(() => expect(del).toHaveBeenCalledWith("/institutions/7/teacher/materials/5"));
  });

  it("refuses a material with no file or link, then publishes with an https link", async () => {
    mountApi();
    post.mockResolvedValue({ data: MATERIAL });
    mount();
    fireEvent.click(await screen.findByRole("tab", { name: "Study Materials" }));
    fireEvent.click(await screen.findByRole("button", { name: "Publish Material" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByRole("combobox", { name: /course/i }), { target: { value: "1" } });
    fireEvent.change(within(dialog).getByLabelText("Title"), { target: { value: "Notes" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Publish" }));
    expect(await within(dialog).findByText(/Upload a file or paste an https link/)).toBeTruthy();
    expect(post).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByPlaceholderText("https://"), { target: { value: "https://x.example/notes.pdf" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/institutions/7/teacher/materials", expect.objectContaining({ course_id: 1, title: "Notes", file_url: "https://x.example/notes.pdf", publish_immediately: true })));
  });

  it("blocks bad marks, saves a valid grade and updates the graded counter at once", async () => {
    mountApi();
    mount();
    fireEvent.click(await screen.findByRole("tab", { name: "Assignments & Grading" }));
    expect(await screen.findByText("2 / 3 submitted")).toBeTruthy();
    expect(screen.getByText("1 / 2 graded")).toBeTruthy();
    fireEvent.click(screen.getByText("Lab 1"));
    fireEvent.click(await screen.findByRole("button", { name: /Student 3/ }));
    const panel = await screen.findByRole("region", { name: "Grading Student 3" });
    expect(within(panel).getByText("my work")).toBeTruthy();
    expect((within(panel).getByText("Open attachment") as HTMLAnchorElement).href).toBe("https://x.example/a");
    const score = within(panel).getByLabelText(/Score/);
    fireEvent.change(score, { target: { value: "25" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Save Grade" }));
    expect(await within(panel).findByText("Marks cannot exceed 20")).toBeTruthy();
    expect(post).not.toHaveBeenCalled();
    post.mockResolvedValue({ data: { submission: { student_id: 3, status: "GRADED", marks_obtained: 18, feedback: "ok", graded_at: "x" }, counters: { total_students: 3, submitted_count: 2, graded_count: 2 } } });
    fireEvent.change(score, { target: { value: "18" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Save Grade" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/institutions/7/teacher/assignments/9/submissions/3/grade", { action: "grade", marks_obtained: 18, feedback: "" }));
    expect(await screen.findAllByText("2 / 2 graded")).toBeTruthy();
    expect(within(panel).getByRole("status").textContent).toMatch(/Grade saved/);
  });

  it("needs feedback to return work, and Next Ungraded jumps to the next pending student", async () => {
    mountApi();
    mount();
    fireEvent.click(await screen.findByRole("tab", { name: "Assignments & Grading" }));
    fireEvent.click(await screen.findByText("Lab 1"));
    fireEvent.click(await screen.findByRole("button", { name: /Student 2/ }));
    let panel = await screen.findByRole("region", { name: "Grading Student 2" });
    fireEvent.click(within(panel).getByRole("button", { name: "Return for Revision" }));
    expect(post).not.toHaveBeenCalled();
    fireEvent.click(within(panel).getByRole("button", { name: /Next Ungraded/ }));
    panel = await screen.findByRole("region", { name: "Grading Student 3" });
    expect(panel).toBeTruthy();
  });

  it("creates an assignment only with valid bounds", async () => {
    mountApi();
    post.mockResolvedValue({ data: ASSIGNMENT });
    mount();
    fireEvent.click(await screen.findByRole("tab", { name: "Assignments & Grading" }));
    fireEvent.click(await screen.findByRole("button", { name: "Create Assignment" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Title"), { target: { value: "Lab 2" } });
    fireEvent.change(within(dialog).getByLabelText("Due date & time"), { target: { value: "2099-01-01T10:00" } });
    fireEvent.change(within(dialog).getByLabelText("Max marks"), { target: { value: "0" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Publish" }));
    expect(await within(dialog).findByText(/whole number from 1 to 1000/)).toBeTruthy();
    expect(post).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText("Max marks"), { target: { value: "50" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/institutions/7/teacher/assignments", expect.objectContaining({ course_id: 1, batch_id: 3, max_marks: 50, save_as_draft: true })));
  });
});
