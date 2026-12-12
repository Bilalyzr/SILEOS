import { describe, expect, it } from "vitest"
import { REPORT_PERIODS, periodLabel, rangeFromDays } from "../campus-range"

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
