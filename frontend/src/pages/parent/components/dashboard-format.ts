/** Safe figures for the dashboard: a missing number reads as zero, never blank or NaN. */
import { inr } from "./parts";

const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);
export const percent = (value: unknown) => `${num(value)}%`;
export const rupees = (value: unknown) => inr.format(num(value));
export const count = num;
