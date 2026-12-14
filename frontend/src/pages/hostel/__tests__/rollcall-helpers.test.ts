import { describe, expect, it } from "vitest";
import type { RollCallEntry } from "@/api/campus-hostel";
import { changes, countStatuses, daysAgo, markRemainingPresent, todayLocal } from "../rollcall-helpers";

const entry = (id: number, over: Partial<RollCallEntry> = {}): RollCallEntry => ({ member_id: id, student_name: `S${id}`, room_number: "101", floor: "1", bed_code: "B1", expected_return_at: null, pass_id: null, status: null, remarks: "", auto: false, ...over });
const away = entry(3, { status: "on_leave", auto: true, expected_return_at: "2026-12-14T18:00:00Z", pass_id: 9 });
const entries = [entry(1), entry(2, { status: "absent", remarks: "Not in room" }), away, entry(4)];

describe("roll call helpers", () => {
  it("counts the draft over the saved marks, with unmarked and total", () => {
    const c = countStatuses(entries, { 1: { status: "late", remarks: "" } });
    expect(c).toMatchObject({ total: 4, late: 1, absent: 1, on_leave: 1, unmarked: 1, present: 0, sick_bay: 0 });
  });

  it("marks only unmarked residents present, never the ones away or already marked", () => {
    const next = markRemainingPresent(entries, {});
    expect(Object.keys(next).map(Number).sort()).toEqual([1, 4]);
    expect(next[1]).toEqual({ status: "present", remarks: "" });
  });

  it("sends only real changes and never a mark for a resident on a gate pass", () => {
    const sent = changes(entries, { 1: { status: "present", remarks: "" }, 2: { status: "absent", remarks: "Not in room" }, 3: { status: "present", remarks: "" }, 4: { status: "sick_bay", remarks: " fever " } });
    expect(sent).toEqual([{ member_id: 1, status: "present", remarks: "" }, { member_id: 4, status: "sick_bay", remarks: "fever" }]);
  });

  it("formats dates as the browser calendar day", () => {
    const now = new Date(2026, 11, 14, 23, 59);
    expect(todayLocal(now)).toBe("2026-12-14");
    expect(daysAgo(7, now)).toBe("2026-12-07");
  });
});
