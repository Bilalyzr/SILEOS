/** Safe formatters shared by the exams and progress pages. */
import { format, isValid, parseISO } from "date-fns";

export function fmtDate(value?: string | null, pattern = "d MMM yyyy"): string {
  if (!value) return "-";
  const parsed = parseISO(value);
  return isValid(parsed) ? format(parsed, pattern) : "-";
}

export const fmtTime = (value?: string | null): string => fmtDate(value, "h:mm a");

export const num = (value: unknown, digits = 2): string => (typeof value === "number" && Number.isFinite(value) ? value.toFixed(digits) : "-");
export const text = (value: unknown): string => (typeof value === "string" || typeof value === "number" ? String(value) : "-");

export function apiError(error: unknown, fallback: string): string {
  const detail = (error as { response?: { data?: { detail?: unknown } } } | null)?.response?.data?.detail;
  return typeof detail === "string" && detail ? detail : fallback;
}

export const httpStatus = (error: unknown): number | undefined => (error as { response?: { status?: number } } | null)?.response?.status;
