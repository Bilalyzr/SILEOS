import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { useAuthStore } from "@/store/auth";

const get = vi.hoisted(() => vi.fn());
const post = vi.hoisted(() => vi.fn());
vi.mock("@/api/axios", () => ({ api: { get, post } }));
vi.mock("@/api/institutions", () => ({
  institutionApi: { list: async () => [{ id: 5, name: "Demo Campus" }], overview: async () => ({ institution: { name: "Demo Campus" } }) },
}));
vi.mock("@/components/layout/CampusWorkspaceShell", () => ({ CampusWorkspaceShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

import { StudentExams } from "../components/exams/StudentExams";
import { subjectMastery, termSummaries } from "../components/exams/exam-calc";
import type { CampusExam, ExamResult } from "../components/exams/exam-types";

const paper = { id: 1, exam_id: 10, batch_id: 2, batch_name: "B1", subject: "Maths", max_marks: 100, pass_marks: 40, starts_at: "2026-12-20T04:00:00+00:00", ends_at: "2026-12-20T07:00:00+00:00", duration_minutes: 180, room: "Hall B-102" };
const exam: CampusExam = { id: 10, term_id: 1, term_name: "Term 1", name: "End Semester", kind: "final", status: "published", papers: [paper] };
const result: ExamResult = { exam: { id: 10, name: "End Semester", status: "published" }, batch_name: "B1", papers: [{ id: 1, subject: "Maths", max_marks: 100, pass_marks: 40 }], member_id: 77, roll_number: "02-0077", marks: { "1": { marks: 72, absent: false, remarks: "" } }, total: 72, max_total: 100, percent: 72, passed: true, rank: 2, students: 30 };

const wire = (opts: { results?: "ok" | "404"; reeval?: "404" | "list" } = {}) => get.mockImplementation(async (url: string) => {
  if (url.endsWith("/exams")) return { data: [exam] };
  if (url.endsWith("/results/me")) { if (opts.results === "404") throw { response: { status: 404, data: { detail: "nope" } } }; return { data: result }; }
  if (url.endsWith("/reevaluation-requests")) {
    if (opts.reeval === "list") return { data: [{ id: 1, exam_id: 10, subject: "Maths", reason: "Totalling error", status: "PENDING", fee_amount: 200, created_at: "2026-12-19T10:00:00Z" }] };
    throw { response: { status: 404, data: { detail: "Not Found" } } };
  }
  if (url.endsWith("/fees/me")) return { data: { student: { member_id: 77 }, assignments: [] } };
  throw new Error(`unexpected ${url}`);
});
const mount = () => {
  useAuthStore.setState({ user: { id: 1, role: "camp_student", display_name: "Sona" } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
  render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><StudentExams /></QueryClientProvider></MemoryRouter>);
};
const SLOW = { timeout: 20000 };
const tab = (name: RegExp) => fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });
afterEach(() => { cleanup(); get.mockReset(); post.mockReset(); });

describe("student exams", () => {
  it("computes term and subject aggregates only from graded marks", () => {
    const rows = [{ exam, result }, { exam: { ...exam, id: 11 }, result: { ...result, marks: { "1": { marks: null, absent: false, remarks: "" } } } }];
    expect(termSummaries(rows)).toEqual([{ term: "Term 1", percent: 72, exams: 1, total: 72, max: 100 }]);
    expect(subjectMastery(rows)).toEqual([{ subject: "Maths", percent: 72, attempts: 1 }]);
  });

  it("lists the timetable with room from GET /exams", async () => {
    wire();
    mount();
    expect(await screen.findByText("Hall B-102", {}, SLOW)).toBeTruthy();
    expect(screen.getByText("Maths")).toBeTruthy();
    expect(document.body.textContent ?? "").not.toMatch(/NaN|undefined|\[object Object\]/);
  });

  it("shows results with a marksheet button using the member id from the result", async () => {
    wire();
    mount();
    await screen.findByText("Hall B-102", {}, SLOW);
    tab(/Results/);
    expect(await screen.findByText("02-0077", { exact: false })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Printable marksheet/ })).toBeTruthy();
    expect(screen.getByText(/SGPA and CGPA are not shown/)).toBeTruthy();
  });

  it("shows the server refusal reason when the hall ticket is withheld", async () => {
    wire();
    get.mockImplementationOnce(async () => ({ data: [exam] }));
    mount();
    await screen.findByText("Hall B-102", {}, SLOW);
    tab(/Hall ticket/);
    const blob = new Blob([JSON.stringify({ detail: "Attendance below 75%." })]);
    get.mockImplementation(async (url: string) => {
      if (url.includes("hall-tickets/me/pdf")) throw { response: { status: 403, data: blob } };
      return { data: url.endsWith("/exams") ? [exam] : { student: { member_id: 77 }, assignments: [] } };
    });
    fireEvent.click(await screen.findByRole("button", { name: /Download hall ticket/ }));
    expect(await screen.findByText("Attendance below 75%.")).toBeTruthy();
  });

  it("renders a not-available-yet state when the re-evaluation list 404s", async () => {
    wire();
    mount();
    await screen.findByText("Hall B-102", {}, SLOW);
    tab(/Re-evaluation/);
    expect(await screen.findByText(/not available yet/)).toBeTruthy();
  });

  it("lists own re-evaluation requests", async () => {
    wire({ reeval: "list" });
    mount();
    await screen.findByText("Hall B-102", {}, SLOW);
    tab(/Re-evaluation/);
    expect(await screen.findByText("Totalling error")).toBeTruthy();
    expect(screen.getByText(/Fee ₹200/)).toBeTruthy();
  });

  it("treats a 404 result as no result yet and shows the empty state", async () => {
    wire({ results: "404" });
    mount();
    await screen.findByText("Hall B-102", {}, SLOW);
    tab(/Results/);
    await waitFor(() => expect(screen.getByText("No results published")).toBeTruthy());
  });
});
