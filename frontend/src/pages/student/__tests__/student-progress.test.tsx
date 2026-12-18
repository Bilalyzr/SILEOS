import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { useAuthStore } from "@/store/auth";

const get = vi.hoisted(() => vi.fn());
vi.mock("@/api/axios", () => ({ api: { get, post: vi.fn() } }));
vi.mock("@/api/institutions", () => ({
  institutionApi: { list: async () => [{ id: 5, name: "Demo Campus" }], overview: async () => ({ institution: { name: "Demo Campus" } }) },
}));
vi.mock("@/components/layout/CampusWorkspaceShell", () => ({ CampusWorkspaceShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

import { StudentProgress } from "../components/progress/StudentProgress";

const paper = { id: 1, exam_id: 10, batch_id: 2, batch_name: "B1", subject: "Maths", max_marks: 100, pass_marks: 40, starts_at: "2026-12-20T04:00:00+00:00", ends_at: "2026-12-20T07:00:00+00:00", duration_minutes: 180, room: "R1" };
const exam = { id: 10, term_id: 1, term_name: "Term 1", name: "End Semester", kind: "final", status: "published", papers: [paper] };
const result = { exam: { id: 10, name: "End Semester", status: "published" }, batch_name: "B1", papers: [{ id: 1, subject: "Maths", max_marks: 100, pass_marks: 40 }], member_id: 77, roll_number: "02-0077", marks: { "1": { marks: 30, absent: false, remarks: "" } }, total: 30, max_total: 100, percent: 30, passed: false, rank: 5, students: 30 };

const mount = () => {
  useAuthStore.setState({ user: { id: 1, role: "camp_student", display_name: "Sona" } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
  render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><StudentProgress /></QueryClientProvider></MemoryRouter>);
};
afterEach(() => { cleanup(); get.mockReset(); });

describe("student progress", () => {
  it("builds KPIs, charts and the at-risk plan from real results and mentor data", async () => {
    get.mockImplementation(async (url: string) => {
      if (url.endsWith("/student/progress")) return { data: { mentor_feedback: [{ date: "2026-12-01", mentor: "Ms Rao", feedback: "Revise algebra", type: "note" }], at_risk_flag: true, intervention_plan: "Weekly tutoring" } };
      if (url.endsWith("/exams")) return { data: [exam] };
      if (url.endsWith("/results/me")) return { data: result };
      if (url.endsWith("/fees/me")) return { data: { student: { member_id: 77 }, assignments: [] } };
      throw new Error(`unexpected ${url}`);
    });
    mount();
    expect(await screen.findByText("Weekly tutoring")).toBeTruthy();
    expect(screen.getByText("Revise algebra")).toBeTruthy();
    expect(screen.getByText("Overall score")).toBeTruthy();
    expect(screen.getAllByText("30.0%", { exact: false }).length).toBeGreaterThan(0);
    expect(await screen.findByRole("button", { name: /Download report card/ })).toBeTruthy();
    expect(document.querySelectorAll(".h-\\[240px\\]").length).toBe(2);
    expect(document.body.textContent ?? "").not.toMatch(/NaN|undefined|\[object Object\]/);
  });

  it("shows empty chart states and omits the report card when no member id is exposed", async () => {
    get.mockImplementation(async (url: string) => ({ data: url.endsWith("/exams") ? [] : url.endsWith("/fees/me") ? {} : {} }));
    mount();
    await waitFor(() => expect(screen.getByText("No graded exams yet, so there is no trend to show.")).toBeTruthy());
    expect(screen.getByText("No subject marks have been published yet.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /report card/i })).toBeNull();
  });

  it("shows an inline error with Retry when exams fail", async () => {
    get.mockRejectedValue({ response: { status: 500, data: { detail: "boom" } } });
    mount();
    expect(await screen.findByText("boom")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /retry|try again/i }).length).toBeGreaterThan(0);
  });
});
