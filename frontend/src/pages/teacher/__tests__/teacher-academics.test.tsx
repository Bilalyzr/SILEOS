import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as React from "react";

const get = vi.hoisted(() => vi.fn());
const post = vi.hoisted(() => vi.fn());
vi.mock("@/api/axios", () => ({ api: { get, post, patch: vi.fn(), delete: vi.fn() } }));
vi.mock("@/pages/campus/workspace-helpers", () => ({
  useWorkspace: () => ({ ws: { institutionId: 7, institutionName: "Sona" }, loading: false }),
  WorkspaceFrame: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/auth/rbac/usePermission", () => ({ usePermission: () => ({ role: "camp_teacher", can: () => true }) }));
vi.mock("react-hot-toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { TeacherAcademics } from "../components/academics/TeacherAcademics";

// Monday 21 Dec 2026, 10:00 local: the 09:30-10:30 class is the current one.
const SLOT = { id: 41, day_of_week: 1, period_no: 1, start_time: "09:30", end_time: "10:30", course_id: 3, course_code: "CS201", course_name: "Data Structures",
  batch_id: 5, batch_name: "CSE-A", room_no: "R1", status: "REGULAR", attendance_status: "PENDING", date: "2026-12-21" };
const ROSTER = [{ student_id: 11, student_name: "Asha Rao", pre_tagged_od: false }, { student_id: 12, student_name: "Ben Joy", pre_tagged_od: true }];
const OD = { id: 9, student_member_id: 11, student_name: "Asha Rao", student_admission_no: "R01", batch_id: 5, batch_name: "CSE-A", leave_type: "ON_DUTY_EVENT",
  from_date: "2026-12-22", to_date: "2026-12-22", reason: "Hackathon", attachment_url: null, status: "PENDING", reviewed_by: null, reviewed_at: null, review_remark: null, attendance_pct: 82 };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 21, 10, 0, 0) });
  get.mockImplementation(async (url: string) => ({
    data: url.endsWith("/timetable") ? [SLOT] : url.includes("/students/batch/") ? ROSTER : url.endsWith("/attendance/session") ? { id: 41, date: "2026-12-21", slot_id: 41, course_id: 3, batch_id: 5, teacher_id: 1, status: "OPEN", entries: [], submitted_at: null }
      : url.endsWith("/od-requests") ? [OD] : [],
  }));
  post.mockResolvedValue({ data: { saved: 2 } });
});
afterEach(() => { cleanup(); get.mockReset(); post.mockReset(); vi.useRealTimers(); });

const mount = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><TeacherAcademics /></QueryClientProvider>);

describe("teacher academics", () => {
  it("shows the current class and opens its register for that class's own date", async () => {
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "Mark Attendance →" }));
    await screen.findByText("Mark All Remaining Present");
    await waitFor(() => expect(get).toHaveBeenCalledWith("/institutions/7/teacher/attendance/session", { params: { slot_id: 41, date: "2026-12-21" } }));
    expect(get).toHaveBeenCalledWith("/institutions/7/teacher/students/batch/5", { params: { date: "2026-12-21" } });
    expect(await screen.findByText("Asha Rao")).toBeTruthy();
  });

  it("submits the full register with the approved OD student pre-tagged", async () => {
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "Mark Attendance →" }));
    await screen.findByText("Asha Rao");
    fireEvent.click(screen.getByRole("button", { name: "Mark All Remaining Present" }));
    fireEvent.click(screen.getByRole("button", { name: "Submit Attendance" }));
    fireEvent.click(await screen.findByRole("button", { name: "Submit" }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    const [url, body] = post.mock.calls[0];
    expect(url).toBe("/institutions/7/teacher/attendance/submit");
    expect(body.session_id).toBe(41);
    expect(body.entries.map((e: { student_id: number; status: string }) => [e.student_id, e.status])).toEqual([[11, "PRESENT"], [12, "OD"]]);
  });

  it("lists student OD requests for approval", async () => {
    mount();
    fireEvent.mouseDown(await screen.findByRole("tab", { name: "OD Approvals" }), { button: 0 });
    fireEvent.click(await screen.findByRole("tab", { name: "OD Approvals" }));
    expect(await screen.findByText("Asha Rao")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "View" }));
    expect(await screen.findByText("Hackathon")).toBeTruthy();
  });
});
