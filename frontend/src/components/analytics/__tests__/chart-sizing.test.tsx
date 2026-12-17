import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import * as React from "react";
import { AttendanceTrendChart } from "@/pages/hostel/components/AttendanceTrendChart";
import { BedStatusDonut } from "@/pages/hostel/components/BedStatusDonut";
import { BlockBedsChart } from "@/pages/hostel/components/BlockBedsChart";
import {
  ComparisonBarChart,
  DistributionDonutChart,
  FunnelBarChart,
  TrendAreaChart,
} from "@/components/analytics";

/**
 * ResponsiveContainer clones its single child with the measured width/height.
 * The chart wrappers must hand those to the recharts chart, otherwise the chart
 * has no size and renders nothing (blank chart tiles on live dashboards).
 */
const SIZE = { width: 400, height: 240 };
const pts = [{ label: "A", value: 3 }, { label: "B", value: 5 }];

describe("chart wrappers forward the size ResponsiveContainer measures", () => {
  it.each([
    ["TrendAreaChart", <TrendAreaChart key="t" data={pts} {...SIZE} />],
    ["FunnelBarChart", <FunnelBarChart key="f" data={pts} {...SIZE} />],
    ["DistributionDonutChart", <DistributionDonutChart key="d" data={pts} {...SIZE} />],
    ["BlockBedsChart", <BlockBedsChart key="b" blocks={[{ name: "A", occupied: 1, available: 2, maintenance: 0, reserved: 0 }]} {...SIZE} />],
    ["BedStatusDonut", <BedStatusDonut key="o" occupancy={{ occupied: 1, beds: 4, pct: 25, available: 3, maintenance: 0, reserved: 0 }} {...SIZE} />],
    ["AttendanceTrendChart", <AttendanceTrendChart key="a" trend={[{ label: "1 Dec", roll_call_pct: 90, dinner_plates: 10 }]} {...SIZE} />],
    ["ComparisonBarChart", <ComparisonBarChart key="c" data={[{ label: "A", a: 1, b: 2 }] as never} {...SIZE} />],
  ])("%s renders an svg surface", (_name, el) => {
    const { container } = render(<div>{el as React.ReactElement}</div>);
    const svg = container.querySelector("svg.recharts-surface");
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute("width")).toBe("400");
  });
});
