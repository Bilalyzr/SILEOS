import type { AdmissionApplication, ApplicationStage } from "@/types/campus-admin";

export type StageFilter = "ALL" | Exclude<ApplicationStage, "REJECTED">;

export const STAGE_PILLS: readonly { key: StageFilter; label: string }[] = [
  { key: "ALL", label: "All" },
  { key: "INQUIRY", label: "Inquiry" },
  { key: "APPLIED", label: "Applied" },
  { key: "DOCS_VERIFIED", label: "Docs Verified" },
  { key: "SHORTLISTED", label: "Shortlisted" },
  { key: "OFFER_SENT", label: "Offer Sent" },
  { key: "ENROLLED", label: "Enrolled" },
  { key: "WAITLISTED", label: "Waitlisted" },
];

export const STAGE_LABEL: Record<ApplicationStage, string> = {
  INQUIRY: "Inquiry", APPLIED: "Applied", DOCS_VERIFIED: "Docs Verified", SHORTLISTED: "Shortlisted",
  OFFER_SENT: "Offer Sent", ENROLLED: "Enrolled", WAITLISTED: "Waitlisted", REJECTED: "Rejected",
};

export function countByStage(rows: readonly AdmissionApplication[]): Record<StageFilter, number> {
  const out = { ALL: rows.length, INQUIRY: 0, APPLIED: 0, DOCS_VERIFIED: 0, SHORTLISTED: 0, OFFER_SENT: 0, ENROLLED: 0, WAITLISTED: 0 } as Record<StageFilter, number>;
  for (const r of rows) if (r.stage !== "REJECTED") out[r.stage] += 1;
  return out;
}
