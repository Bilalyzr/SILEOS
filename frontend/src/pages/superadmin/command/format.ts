/** Safe number formatting: a missing or broken value reads as zero, never blank or NaN. */
import { formatINRCompact } from "@/components/analytics/ChartTooltip";

export const num = (value: unknown): number => (Number.isFinite(Number(value)) ? Number(value) : 0);
export const count = (value: unknown) => num(value).toLocaleString("en-IN");
export const percent = (value: unknown) => `${Math.round(num(value) * 10) / 10}%`;
export const money = (value: unknown) => formatINRCompact(num(value));
export const signedMoney = (value: unknown) => `${num(value) >= 0 ? "+" : "−"}${money(Math.abs(num(value)))}`;
