import { describe, expect, it } from "vitest"
import { REPORT_PERIODS, dashboardRange, monthRange, periodLabel, rangeFromDays } from "../campus-range"

describe("report periods", () => {
  it("counts today as the last day", () => {
    const now = new Date("2026-12-12T09:00:00Z")
    expect(rangeFromDays(1, now)).toEqual({ start: "2026-12-12", end: "2026-12-12" })
    expect(rangeFromDays(7, now)).toEqual({ start: "2026-12-06", end: "2026-12-12" })
    expect(rangeFromDays(30, now)).toEqual({ start: "2026-11-13", end: "2026-12-12" })
  })
  it("labels the periods", () => {
    expect(REPORT_PERIODS.map(periodLabel)).toEqual(["Last 7 days", "Last 30 days", "Last 90 days", "Last year"])
  })
})

describe("month and custom ranges", () => {
  const now = new Date(2026, 11, 12); // 12 Dec 2026, local
  it("gives this month so far and the whole of last month", () => {
    expect(monthRange("this", now)).toEqual({ start: "2026-12-01", end: "2026-12-12" });
    expect(monthRange("last", now)).toEqual({ start: "2026-11-01", end: "2026-11-30" });
    expect(monthRange("last", new Date(2027, 0, 5))).toEqual({ start: "2026-12-01", end: "2026-12-31" });
  });
  it("uses the typed dates only when both are valid and in order", () => {
    expect(dashboardRange("custom", "2026-11-03", "2026-11-09", now)).toEqual({ start: "2026-11-03", end: "2026-11-09" });
    expect(dashboardRange("custom", "2026-11-09", "2026-11-03", now)).toBeNull();
    expect(dashboardRange("custom", "2026-11-03", "", now)).toBeNull();
    expect(dashboardRange("30", "", "", now)).toBeNull();
    expect(dashboardRange("this_month", "", "", now)).toEqual({ start: "2026-12-01", end: "2026-12-12" });
  });
});
