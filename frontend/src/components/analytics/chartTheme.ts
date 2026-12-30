/** The one palette and chart chrome every Campus OS dashboard draws with. */
export const PALETTE = {
  accent: "#EA580C",
  accentHover: "#C2410C",
  navy: "#0F172A",
  sky: "#0284C7",
  emerald: "#10B981",
  amber: "#F59E0B",
  rose: "#E11D48",
  slate: "#94A3B8",
  grid: "#E2E8F0",
  axis: "#64748B",
  track: "#F1F5F9",
} as const;

export const SERIES = [PALETTE.accent, PALETTE.navy, PALETTE.sky, PALETTE.emerald, PALETTE.amber, PALETTE.rose] as const;

export const AXIS_TICK = { fontSize: 12, fill: PALETTE.axis };
/** Spread onto XAxis / YAxis. */
export const AXIS = { axisLine: false, tickLine: false, tick: AXIS_TICK } as const;
/** Spread onto CartesianGrid. */
export const GRID = { vertical: false, stroke: PALETTE.grid, strokeDasharray: "3 3" } as const;
export const CURSOR = { fill: "#0F172A0A" };
export const BAR = { radius: [6, 6, 0, 0] as [number, number, number, number], maxBarSize: 38 };
export const LINE = { type: "monotone" as const, strokeWidth: 2.2, dot: false, activeDot: { r: 4 } };
export const DONUT = { innerRadius: "68%", outerRadius: "86%", stroke: "none", cornerRadius: 4 };
export const LEGEND_STYLE = { fontSize: 12, color: PALETTE.axis };
