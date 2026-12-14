/** Pure helpers for the complaints screens. The lifecycle mirrors the server's transition table. */
import type { ComplaintCategory, ComplaintPriority, ComplaintStatus, HostelComplaint } from "@/api/campus-hostel";

export const CATEGORY_LABEL: Record<ComplaintCategory, string> = {
  electrical: "Electrical",
  plumbing: "Plumbing",
  carpentry: "Carpentry",
  wifi: "Wi-Fi",
  housekeeping: "Housekeeping",
  security: "Security",
  discipline: "Discipline",
  maintenance: "Maintenance",
  cleanliness: "Cleanliness",
  food: "Food",
  noise: "Noise",
  other: "Other",
};
/** What a warden can log. Older categories still display and filter, but new tickets use these. */
export const LOGGABLE: ComplaintCategory[] = ["electrical", "plumbing", "carpentry", "wifi", "housekeeping", "security", "discipline"];

export const PRIORITIES: ComplaintPriority[] = ["low", "medium", "high", "critical"];
export const PRIORITY_LABEL: Record<ComplaintPriority, string> = { low: "Low", medium: "Medium", high: "High", critical: "Critical" };
export const STATUS_LABEL: Record<ComplaintStatus, string> = { open: "Open", assigned: "Assigned", in_progress: "In progress", resolved: "Resolved", closed: "Closed" };

/** Which statuses a ticket can move to by the status call (assigning is its own step). */
export const NEXT: Record<ComplaintStatus, ComplaintStatus[]> = {
  open: ["closed"],
  assigned: ["in_progress", "closed"],
  in_progress: ["resolved"],
  resolved: ["closed", "in_progress"],
  closed: [],
};

export const isOpenState = (status: ComplaintStatus): boolean => status === "open" || status === "assigned" || status === "in_progress";

/** Only open, unresolved tickets can hold a bed. */
export const canHoldBed = (c: HostelComplaint): boolean => isOpenState(c.status) && c.room_id !== null;

export const hoursLeft = (c: HostelComplaint, now: number = Date.now()): number => (Date.parse(c.sla_due_at) - now) / 3_600_000;
