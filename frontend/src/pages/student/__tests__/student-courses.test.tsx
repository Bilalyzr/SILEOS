import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { format, addDays } from "date-fns";
import { mountStudent } from "./student-test-harness";

const get = vi.hoisted(() => vi.fn());
const put = vi.hoisted(() => vi.fn());
vi.mock("@/api/axios", () => ({ api: { get, post: vi.fn(), put } }));
vi.mock("@/api/institutions", () => ({
  institutionApi: { list: async () => [{ id: 5, name: "Demo Campus" }], overview: async () => ({ institution: { name: "Demo Campus" }, batches: [{ id: 9, name: "CSE-A" }] }) },
}));
vi.mock("@/components/layout/CampusWorkspaceShell", () => ({ CampusWorkspaceShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

import { StudentCourses } from "../components/courses/StudentCourses";
import { completionPct } from "../components/courses/courses-shared";
import { countdown, toView } from "../components/courses/assessment-utils";

afterEach(() => { cleanup(); get.mockReset(); put.mockReset(); });

const day = (n: number) => format(addDays(new Date(), n), "yyyy-MM-dd");
const course = { id: 3, title: "Discrete Mathematics", summary: "Logic and sets", batch_id: 9, published: true, lessons: 4, completed: 1 };
const detail = { ...course, content: [{ id: 11, title: "Propositional logic", body: "Truth tables", resource_id: 70, completed: true }, { id: 12, title: "Sets", body: null, resource_id: null, completed: false }] };

const wire = () => get.mockImplementation(async (url: string) => {
  if (/learning-courses\/3$/.test(url)) return { data: detail };
  if (/learning-courses$/.test(url)) return { data: [course] };
  if (/\/resources$/.test(url)) return { data: [{ id: 70, title: "Logic notes", filename: "resource.pdf", batch_id: 9, created_at: "2026-12-01T00:00:00Z" }] };
  if (/\/academics/.test(url)) return { data: { students: [], attendance: [], assessments: [
    { id: 1, title: "Quiz 1", term_id: null, max_score: 20, due_on: day(3), scores: [] },
    { id: 2, title: "Midterm", term_id: null, max_score: 50, due_on: day(-5), scores: [{ member_id: 1, score: 42, feedback: "Well done" }] },
  ] } };
  return { data: [] };
});
const open = (name: RegExp) => { const t = screen.getByRole("tab", { name }); fireEvent.mouseDown(t, { button: 0 }); fireEvent.click(t); };

describe("assessment helpers", () => {
  const now = new Date();
  it("derives status and countdown without NaN", () => {
    expect(toView({ id: 1, title: "A", term_id: null, max_score: 10, due_on: day(2), scores: [] }, now)).toMatchObject({ status: "due", daysLeft: 2 });
    expect(countdown(toView({ id: 1, title: "A", term_id: null, max_score: 10, due_on: day(-1), scores: [] }, now))).toBe("1 day overdue");
    expect(toView({ id: 1, title: "A", term_id: null, max_score: 10, due_on: null, scores: [{ member_id: 1, score: 7, feedback: null }] }, now).status).toBe("graded");
    expect(countdown(toView({ id: 1, title: "A", term_id: null, max_score: 10, due_on: null, scores: [] }, now))).toBe("No due date");
    expect(completionPct({ lessons: 0, completed: 0 })).toBe(0);
    expect(completionPct({ lessons: 4, completed: 1 })).toBe(25);
  });
});

describe("StudentCourses", () => {
  it("shows campus courses with live syllabus completion and marks a unit complete", async () => {
    wire();
    put.mockResolvedValue({ data: { completed: true } });
    mountStudent(StudentCourses);
    fireEvent.click(await screen.findByRole("button", { name: /Discrete Mathematics/ }));
    expect(await screen.findByText("Unit 2: Sets")).toBeTruthy();
    expect(screen.getAllByText(/1 \/ 4 units \(25%\)/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Mark complete" }));
    await waitFor(() => expect(put).toHaveBeenCalledWith("/institutions/5/learning-courses/3/lessons/12/complete"));
  });

  it("lists unit-wise materials and batch resources", async () => {
    wire();
    mountStudent(StudentCourses);
    await screen.findByText("Discrete Mathematics");
    open(/Study materials/);
    expect(await screen.findByText("Unit 1: Propositional logic")).toBeTruthy();
    expect(await screen.findByText("Logic notes")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /Download/ }).length).toBeGreaterThanOrEqual(2);
  });

  it("shows the assessment desk with countdown, score and feedback", async () => {
    wire();
    mountStudent(StudentCourses);
    await screen.findByText("Discrete Mathematics");
    open(/Assignment desk/);
    expect(await screen.findByText("Quiz 1")).toBeTruthy();
    expect(screen.getByText(/Due in 3 days/)).toBeTruthy();
    expect(screen.getByText("42 / 50")).toBeTruthy();
    expect(screen.getByText(/Faculty feedback: Well done/)).toBeTruthy();
    expect(document.body.textContent ?? "").not.toMatch(/NaN|undefined|\[object Object\]/);
  });

  it("shows an inline retry when the courses call fails", async () => {
    get.mockRejectedValue({ response: { status: 500, data: { detail: "boom" } } });
    mountStudent(StudentCourses);
    expect((await screen.findAllByRole("button", { name: /try again/i })).length).toBeGreaterThan(0);
  });
});
