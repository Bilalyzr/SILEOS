import { describe, expect, it } from "vitest";
import { attendanceBars, blueprintKpis, kpisFrom, studentHref, termTrend, timeOf } from "../components/dashboard/dashboard-helpers";

// The API stores term history and similar fields as free-form JSON, and a course can be deleted under its attendance rows.
const junk = [null, undefined, 0, "x", {}, [null, 7, "s", { a: 1 }], { term_history: { a: 1 } }] as never[];

describe("student dashboard helpers tolerate malformed API data", () => {
  it("attendanceBars survives null names, null rows and non-arrays", () => {
    expect(attendanceBars([{ course_name: null, percentage: "81.5" }, null, { percentage: NaN }] as never)).toEqual([
      { label: "Course", percentage: 81.5 }, { label: "Course", percentage: 0 },
    ]);
    for (const j of junk) expect(() => attendanceBars(j)).not.toThrow();
  });
  it("termTrend survives term_history that is an object, null items or missing labels", () => {
    expect(termTrend({ term_history: [null, { sgpa: "8.2" }, { termLabel: "T2", percentage: 71 }] } as never)).toEqual([
      { label: "Term", value: 8.2 }, { label: "T2", value: 71 },
    ]);
    for (const j of junk) expect(() => termTrend(j)).not.toThrow();
  });
  it("blueprintKpis survives numeric metric values, assignments without due dates and odd fee data", () => {
    const kpis = blueprintKpis({
      metrics: [{ key: "attendance", label: "Attendance", value: 82 as never }, null as never],
      attendance: [{ course_name: "A", percentage: 90 }],
      progress: { term_history: [{ termLabel: 5, sgpa: 0, percentage: 66 }] } as never,
      assignments: [{ id: 1, title: null as never, due_at: null as never, submission: null }, null as never],
      fees: { assignments: "none" as never },
    });
    expect(kpis).toHaveLength(4);
    expect(kpis[0].value).toBe("82");
    expect(kpis[2].value).toBe("1");
    for (const a of junk) for (const b of junk) expect(() => blueprintKpis({ metrics: a, attendance: b, progress: a, assignments: b, fees: a })).not.toThrow();
  });
  it("kpisFrom, studentHref and timeOf never throw", () => {
    expect(() => kpisFrom([{ label: 3, value: 9 } as never, null as never])).not.toThrow();
    expect(studentHref(42 as never, "/student/progress")).toBe("/student/progress");
    expect(timeOf(undefined)).toBe("");
  });
});
