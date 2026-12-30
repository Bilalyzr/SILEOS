export type TimeRange = "7D" | "30D" | "Term" | "YTD";

export const RANGE_DAYS: Record<TimeRange, number> = {
  "7D": 7,
  "30D": 30,
  Term: 90,
  YTD: 365,
};

export const TIME_RANGES: readonly TimeRange[] = ["7D", "30D", "Term", "YTD"];
