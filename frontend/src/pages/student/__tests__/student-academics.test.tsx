import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { addDays, format, setHours, setMinutes, startOfWeek } from "date-fns";
import { mountStudent } from "./student-test-harness";

const get = vi.hoisted(() => vi.fn());
vi.mock("@/api/axios", () => ({ api: { get, post: vi.fn() } }));
vi.mock("@/api/institutions", () => ({
  institutionApi: { list: async () => [{ id: 5, name: "Demo Campus" }], overview: async () => ({ institution: { name: "Demo Campus" }, batches: [{ id: 9, name: "CSE-A" }] }) },
}));
vi.mock("@/components/layout/CampusWorkspaceShell", () => ({ CampusWorkspaceShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

import { StudentAcademics } from "../components/academics/StudentAcademics";
import { classesCanSkip, classesNeeded, summarize } from "../components/academics/attendance-utils";
import { currentAndNext, groupByWeekday, weekdayIndex } from "../components/academics/timetable-utils";
import type { PilotEvent } from "../components/academics/campus-api";

const at = (offsetDays: number, h: number, m = 0) => setMinutes(setHours(addDays(startOfWeek(new Date(), { weekStartsOn: 1 }), offsetDays), h), m).toISOString();
const ev = (id: number, kind: string, s: string, e: string, extra: Partial<PilotEvent> = {}): PilotEvent => ({
  id, title: `Event ${id}`, kind, starts_at: s, ends_at: e, batch_id: 9, batch_name: "CSE-A", teacher_member_id: 3,
  substitute_member_id: null, substitute_name: null, location: "Room 12", description: "", ...extra,
});
afterEach(() => { cleanup(); get.mockReset(); });

describe("attendance maths", () => {
  it("computes classes needed with ceil((0.75*total - attended)/0.25)", () => {
    expect(classesNeeded(6, 10)).toBe(6);
    expect(classesNeeded(3, 4)).toBe(0);
    expect(classesNeeded(0, 0)).toBe(0);
    expect(classesCanSkip(9, 10)).toBe(2);
    expect(classesCanSkip(6, 10)).toBe(0);
  });
  it("counts present and late as attended and leaves excused days out", () => {
    const t = summarize([{ day: "1", status: "present" }, { day: "2", status: "late" }, { day: "3", status: "absent" }, { day: "4", status: "excused" }]);
    expect(t).toMatchObject({ attended: 2, total: 3, excused: 1 });
    expect(t.pct).toBeCloseTo(66.67, 1);
    expect(summarize([]).pct).toBeNull();
  });
});

describe("timetable maths", () => {
  const events = [ev(1, "class", at(0, 9), at(0, 10)), ev(2, "class", at(0, 11), at(0, 12)), ev(3, "exam", at(1, 9), at(1, 12))];
  it("groups only class events by weekday in time order", () => {
    const days = groupByWeekday(events);
    expect(days[0]?.map((e) => e.id)).toEqual([1, 2]);
    expect(days[1]).toEqual([]);
    expect(weekdayIndex(new Date(at(6, 9)))).toBe(6);
  });
  it("finds the current and next class from the clock", () => {
    const now = new Date(at(0, 9, 30));
    expect(currentAndNext(events, now)).toMatchObject({ current: { id: 1 }, next: { id: 2 } });
    expect(currentAndNext(events, new Date(at(0, 10, 30)))).toMatchObject({ current: null, next: { id: 2 } });
    expect(currentAndNext(events, new Date(at(5, 10)))).toEqual({ current: null, next: null });
  });
});

const today = format(new Date(), "yyyy-MM-dd");
const yesterday = format(addDays(new Date(), -1), "yyyy-MM-dd");
const academics = (params?: { params?: { day?: string } }) => {
  const day = params?.params?.day;
  const attendance = day === today ? [{ member_id: 1, status: "absent", day }] : day === yesterday ? [{ member_id: 1, status: "present", day }] : [];
  return { students: [], attendance, assessments: [] };
};
const wire = () => get.mockImplementation(async (url: string, cfg?: { params?: { day?: string } }) => {
  if (/pilot\/events/.test(url)) {
    return { data: [ev(1, "class", at(0, 0, 1), at(6, 23, 59), { title: "Maths Lecture", substitute_name: "Dr Rao" }), ev(2, "holiday", at(2, 0), at(2, 23), { title: "Founders Day" })] };
  }
  if (/\/academics/.test(url)) return { data: academics(cfg) };
  return { data: [] };
});

describe("StudentAcademics", () => {
  it("renders the weekly timetable from pilot events with room and substitute tags", async () => {
    wire();
    mountStudent(StudentAcademics);
    await waitFor(() => expect(screen.getAllByText("Maths Lecture").length).toBeGreaterThan(0));
    expect(screen.getAllByText(/Substitute: Dr Rao/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Room 12").length).toBeGreaterThan(0);
    expect(screen.getByText("Current class")).toBeTruthy();
    expect(document.body.textContent ?? "").not.toMatch(/NaN|undefined|\[object Object\]/);
  });

  it("warns below 75% and shows the classes needed on the attendance tab", async () => {
    wire();
    mountStudent(StudentAcademics);
    fireEvent.mouseDown(await screen.findByRole("tab", { name: /^Attendance$/ }), { button: 0 });
    fireEvent.click(screen.getByRole("tab", { name: /^Attendance$/ }));
    const alert = await screen.findByText(/below 75%/);
    expect(alert.textContent).toMatch(/next 2 classes/);
  });

  it("lists the day-by-day log and the academic calendar", async () => {
    wire();
    mountStudent(StudentAcademics);
    fireEvent.mouseDown(await screen.findByRole("tab", { name: /Attendance log/ }), { button: 0 });
    fireEvent.click(screen.getByRole("tab", { name: /Attendance log/ }));
    await waitFor(() => expect(screen.getAllByText("absent").length).toBeGreaterThan(0));
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Academic calendar/ }), { button: 0 });
    fireEvent.click(screen.getByRole("tab", { name: /Academic calendar/ }));
    await waitFor(() => expect(screen.getByText("Founders Day")).toBeTruthy());
    expect(screen.queryByText("Maths Lecture")).toBeNull();
  });

  it("shows a retry button when the events call fails", async () => {
    get.mockRejectedValue({ response: { status: 500, data: { detail: "boom" } } });
    mountStudent(StudentAcademics);
    expect((await screen.findAllByRole("button", { name: /try again/i })).length).toBeGreaterThan(0);
  });
});
