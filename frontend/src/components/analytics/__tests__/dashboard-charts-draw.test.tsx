/** ResponsiveContainer passes the measured size to its child: a chart wrapper that drops it renders a blank card. */
import { render } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it } from "vitest";
import { AttendanceTrend } from "@/pages/admin/components/executive/AttendanceTrend";
import { CapacityRings } from "@/pages/admin/components/executive/CapacityRings";
import { FeesAdmissionsChart } from "@/pages/admin/components/executive/FeesAdmissionsChart";
import { AttendanceChart } from "@/pages/teacher/components/dashboard/AttendanceChart";
import { ScoreChart } from "@/pages/teacher/components/dashboard/ScoreChart";

const sized = (chart: React.ReactElement) => render(React.cloneElement(chart, { width: 500, height: 240 } as object)).container;

describe("dashboard chart wrappers draw at the size they are given", () => {
  it.each([
    ["capacity rings", <CapacityRings key="c" slices={[{ key: "academic", label: "Seats", used: 1, total: 30, pct: 3 }]} />],
    ["fees vs admissions", <FeesAdmissionsChart key="f" data={[{ label: "Jan", collected: 100, admissions: 2 }] as never} />],
    ["attendance trend", <AttendanceTrend key="a" data={[{ label: "Mon", value: 80 }]} floor={75} />],
    ["course attendance", <AttendanceChart key="t" data={[{ label: "Physics", percent: 80 }] as never} target={75} />],
    ["score bands", <ScoreChart key="s" data={[{ label: "90+", count: 3 }] as never} />],
  ])("%s", (_name, chart) => {
    expect(sized(chart).querySelector("svg.recharts-surface")).not.toBeNull();
  });
});
