/** Teacher Batches — formatting and notice-form validation. */
import type { NoticePriority } from "./batches-types";

export const fmtPct = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${Math.round(v * 10) / 10}%`);
export const fmtNum = (v: number | null | undefined) => (v === null || v === undefined ? "—" : String(Math.round(v * 10) / 10));

export function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export const isHttpsUrl = (v: string) => /^https:\/\/[^\s]+$/i.test(v.trim());

export interface NoticeForm { batchId: string; courseId: string; priority: NoticePriority; title: string; body: string; link: string }
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export function validateNotice(f: NoticeForm, file: File | null): Record<"batch" | "title" | "body" | "attachment", string> {
  const title = f.title.trim().length;
  const body = f.body.trim().length;
  return {
    batch: f.batchId ? "" : "Choose a batch",
    title: title < 3 ? "Title needs at least 3 characters" : title > 200 ? "Title can be at most 200 characters" : "",
    body: body < 3 ? "Write at least 3 characters" : body > 5000 ? "Notice can be at most 5000 characters" : "",
    attachment: file && file.size > MAX_UPLOAD_BYTES ? "File is larger than 25 MB" : !file && f.link.trim() && !isHttpsUrl(f.link) ? "Link must start with https://" : "",
  };
}
