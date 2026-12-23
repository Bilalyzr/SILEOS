/** The three guarded actions and what each really does. */
import type { OverrideType } from "@/types/governance";

export interface OverrideAction {
  type: Exclude<OverrideType, "MAINTENANCE_TOGGLE">; title: string; effect: string; phrase: string;
  kind: "receipts" | "sheets" | "students"; search: string;
}

export const OVERRIDE_ACTIONS: OverrideAction[] = [
  { type: "RECEIPT_REVERSAL", title: "Financial Receipt Hard-Reversal", phrase: "REVERSE RECEIPT", kind: "receipts", search: "Receipt number",
    effect: "Posts a reversal entry to the ledger and reopens the invoice balance. The receipt cannot be restored." },
  { type: "EXAM_FORCE_UNLOCK", title: "Force-Unlock Exam Marks Sheet", phrase: "UNLOCK SHEET", kind: "sheets", search: "Exam or subject of a locked sheet",
    effect: "Reopens the sheet for editing and clears its approval. Published cycles are refused." },
  { type: "CLEARANCE_OVERRIDE", title: "Emergency Hall Ticket Clearance", phrase: "GRANT CLEARANCE", kind: "students", search: "Student name or email",
    effect: "Waives the attendance shortage for one exam cycle, so it does not block the hall ticket. It does not expire by itself. Hostel checkout cannot be overridden here." },
];
