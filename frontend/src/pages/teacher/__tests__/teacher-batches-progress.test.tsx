import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as React from "react";

const get = vi.hoisted(() => vi.fn());
const post = vi.hoisted(() => vi.fn());
const patch = vi.hoisted(() => vi.fn());
vi.mock("@/api/axios", () => ({ api: { get, post, patch, delete: vi.fn() } }));
vi.mock("@/pages/campus/workspace-helpers", () => ({ useWorkspace: () => ({ ws: { institutionId: 7 }, loading: false }) }));
// jsdom cannot measure: ResponsiveContainer hands its child a fixed size (as in analytics chart-sizing tests).
vi.mock("recharts", async (orig) => {
  const mod = await orig<typeof import("recharts")>();
  const Responsive = ({ children, height }: { children: React.ReactElement; height: number }) => (
    <div data-testid="responsive" data-height={height}>{React.cloneElement(children, { width: 400, height })}</div>
  );
  return { ...mod, ResponsiveContainer: Responsive };
});

import { TeacherBatches } from "../components/batches/TeacherBatches";
import { TeacherProgress } from "../components/progress/TeacherProgress";
import { legalNext, validateIntervention } from "../components/progress/progress-helpers";

const BATCH = { id: 3, name: "CSE-A", department: "CSE", academic_year: "2026", student_count: 2 };
const ROSTER = [
  { member_id: 11, roll_number: "R01", name: "Asha Rao", attendance_pct: 68.5, latest_score: 42, average: 45, at_risk: true, risk_reasons: ["Attendance below 75%"] },
  { member_id: 12, roll_number: "R02", name: "Ben Joy", attendance_pct: null, latest_score: null, average: null, at_risk: false, risk_reasons: [] },
];
const academic = (verified: boolean) => ({
  ...ROSTER[0], batch_name: "CSE-A", attendance_counts: { present: 20, absent: 8, late: 1, excused: 0 }, recent_absences: ["2026-12-01"],
  recent_marks: [{ title: "Quiz 1", score: 8, max: 20, pct: 40, date: "2026-12-02" }],
  guardian: { name: "Meera Rao", relation: "Mother", phone: "+91 99999 00000", verified }, mentor_notes: [],
});
const COURSE = { course_id: 1, course_code: "CS201", course_name: "Data Structures", batch_id: 3, batch_name: "CSE-A", enrolled_count: 2, syllabus_total_units: 0, syllabus_completed_units: 0, syllabus_pct: 0 };
const ANALYTICS = {
  student_count: 2, scored_count: 1,
  distribution: [{ label: "90+", count: 0 }, { label: "75–89", count: 0 }, { label: "60–74", count: 0 }, { label: "40–59", count: 1 }, { label: "<40", count: 0 }],
  batch_trend: [{ label: "CSE-A", attendance: 70, performance: 45 }], term_trend: [{ label: "2026-11", average: 40 }, { label: "2026-12", average: 45 }],
  at_risk: [{ member_id: 11, name: "Asha Rao", roll_number: "R01", batch_name: "CSE-A", attendance_pct: 68.5, latest_score: 42, average: 45, at_risk: true, risk_reasons: ["Attendance below 75%"], has_open_intervention: false }],
};
const IV = { id: 5, student_member_id: 11, student_name: "Asha Rao", trigger_reason: "Low attendance", notes: "", action_plan: "Weekly check-in", follow_up_on: null, status: "in_progress", created_at: "2026-12-05T09:00:00Z" };

let guardianVerified = true;
function mountApi() {
  get.mockImplementation(async (url: string) => {
    const data = url.endsWith("/batches") ? [BATCH] : url.endsWith("/batches/3/students") ? ROSTER : url.endsWith("/students/11/academic") ? academic(guardianVerified)
      : url.endsWith("/courses") ? [COURSE] : url.endsWith("/notices") ? [] : url.endsWith("/progress/analytics") ? ANALYTICS : url.endsWith("/interventions") ? [IV] : [];
    return { data };
  });
}
const wrap = (el: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{el}</QueryClientProvider>);
afterEach(() => { cleanup(); get.mockReset(); post.mockReset(); patch.mockReset(); guardianVerified = true; });

describe("helpers", () => {
  it("offers only legal status moves", () => {
    expect(legalNext("open")).toEqual(["in_progress"]);
    expect(legalNext("in_progress")).toEqual(["open", "resolved"]);
    expect(legalNext("resolved")).toEqual(["open"]);
  });
  it("rejects past follow-up dates and short text", () => {
    expect(validateIntervention({ reason: "ab", notes: "", plan: "", followUp: "2020-01-01" }, "2026-12-19")).toMatchObject({ reason: expect.any(String), plan: expect.any(String), followUp: expect.any(String) });
    expect(Object.values(validateIntervention({ reason: "Low", notes: "", plan: "Plan", followUp: "2026-12-19" }, "2026-12-19")).every((e) => e === "")).toBe(true);
  });
});

describe("/teacher/batches", () => {
  it("renders the roster with an at-risk badge and dashes for missing values", async () => {
    mountApi();
    wrap(<TeacherBatches />);
    const row = (await screen.findByText("Asha Rao")).closest("tr")!;
    expect(within(row).getByText("At risk").parentElement?.getAttribute("title")).toBe("Attendance below 75%");
    expect(within(row).getByText("68.5%")).toBeTruthy();
    expect(within(screen.getByText("Ben Joy").closest("tr")!).getAllByText("—").length).toBeGreaterThanOrEqual(3);
  });

  it.each([[true, "Verified"], [false, "Unverified"]])("drawer shows guardian as %s and has no edit controls", async (verified, label) => {
    guardianVerified = verified;
    mountApi();
    wrap(<TeacherBatches />);
    fireEvent.click(await screen.findByText("Asha Rao"));
    const drawer = await screen.findByRole("dialog", { name: "Asha Rao" });
    expect(await within(drawer).findByText("Meera Rao")).toBeTruthy();
    expect(within(drawer).getByText(label)).toBeTruthy();
    expect(within(drawer).getByText("Quiz 1")).toBeTruthy();
    const names = within(drawer).getAllByRole("button").map((b) => b.getAttribute("aria-label") ?? b.textContent ?? "");
    expect(names.some((n) => /save|edit|update|fee|hostel/i.test(n))).toBe(false);
  });

  it("blocks an empty notice and posts the right body", async () => {
    mountApi();
    post.mockResolvedValue({ data: {} });
    wrap(<TeacherBatches />);
    fireEvent.click(await screen.findByRole("tab", { name: "Batch Notices" }));
    fireEvent.click(await screen.findByRole("button", { name: /post class notice/i }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Post notice" }));
    expect((await within(dialog).findAllByRole("alert")).length).toBeGreaterThanOrEqual(2);
    expect(post).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText("Course (optional)"), { target: { value: "1" } });
    fireEvent.change(within(dialog).getByLabelText("Priority"), { target: { value: "URGENT" } });
    fireEvent.change(within(dialog).getByLabelText("Title"), { target: { value: "Lab moved" } });
    fireEvent.change(within(dialog).getByLabelText("Notice"), { target: { value: "Lab is in room 4" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Post notice" }));
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(post.mock.calls[0][0]).toBe("/institutions/7/teacher/notices");
    expect(post.mock.calls[0][1]).toEqual({ batch_id: 3, course_id: 1, title: "Lab moved", body: "Lab is in room 4", priority: "URGENT", attachment: null });
  });
});

describe("/teacher/progress", () => {
  it("renders both charts inside min-w-0 cells with a 240px ResponsiveContainer", async () => {
    mountApi();
    const { container } = wrap(<TeacherProgress />);
    await screen.findByText("Score distribution");
    const boxes = screen.getAllByTestId("responsive");
    expect(boxes).toHaveLength(2);
    for (const b of boxes) {
      expect(b.getAttribute("data-height")).toBe("240");
      expect(b.closest(".min-w-0")).not.toBeNull();
    }
    expect(container.querySelector(".grid.lg\\:grid-cols-2")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "By month" }));
    expect(screen.getAllByTestId("responsive")).toHaveLength(2);
  });

  it("logs an intervention with the prefilled reason", async () => {
    mountApi();
    post.mockResolvedValue({ data: IV });
    wrap(<TeacherProgress />);
    fireEvent.click(await screen.findByRole("button", { name: "Log intervention for Asha Rao" }));
    const drawer = await screen.findByRole("dialog", { name: /Log intervention/ });
    expect((within(drawer).getByLabelText("Trigger reason") as HTMLInputElement).value).toBe("Attendance below 75%");
    fireEvent.click(within(drawer).getByRole("button", { name: "Save intervention" }));
    expect((await within(drawer).findAllByRole("alert")).length).toBeGreaterThan(0);
    expect(post).not.toHaveBeenCalled();
    fireEvent.change(within(drawer).getByLabelText("Action plan"), { target: { value: "Weekly check-in" } });
    fireEvent.change(within(drawer).getByLabelText("Counselling notes"), { target: { value: "Talked to student" } });
    fireEvent.click(within(drawer).getByRole("button", { name: "Save intervention" }));
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(post.mock.calls[0][1]).toEqual({ student_member_id: 11, trigger_reason: "Attendance below 75%", notes: "Talked to student", action_plan: "Weekly check-in", follow_up_on: null });
  });

  it("offers only legal status moves and patches the chosen one", async () => {
    mountApi();
    patch.mockResolvedValue({ data: { ...IV, status: "resolved" } });
    wrap(<TeacherProgress />);
    const list = await screen.findByRole("list", { name: "Intervention list" });
    const buttons = within(list).getAllByRole("button").map((b) => b.textContent);
    expect(buttons).toEqual(["Open", "Resolved"]);
    fireEvent.click(within(list).getByRole("button", { name: /Resolve Asha Rao/ }));
    await waitFor(() => expect(patch).toHaveBeenCalledWith("/institutions/7/teacher/interventions/5", { status: "resolved" }));
  });
});
