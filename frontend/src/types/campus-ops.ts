/** Phase A4: approvals detail, oversight, resources, notices, settings and profile shapes. */
import type { ApprovalItem } from "./campus-admin";

export interface ApprovalDetail { item: ApprovalItem; facts: { label: string; value: string }[]; notes: string; impact: string; conflict: string | null }
export interface OversightStat { label: string; value: string | number; tone: "neutral" | "good" | "warn" | "bad" }
export interface OversightCard { key: "finance" | "hostel" | "transport"; title: string; href: string; healthy: boolean; alerts: string[]; stats: OversightStat[] }
export interface Oversight { as_of: string; cards: OversightCard[] }

export type RoomKind = "LAB" | "SMART_CLASSROOM" | "SEMINAR_HALL";
export interface Room { id: number; name: string; kind: RoomKind; capacity: number; needs_approval: boolean; active: boolean; pending_bookings: number }
export interface RoomBooking {
  id: number; room_id: number; room_name: string; room_kind: string; member_id: number; member_name: string; starts_at: string; ends_at: string;
  purpose: string; status: "pending" | "approved" | "rejected" | "cancelled"; decision_note: string; conflict: boolean;
}

export interface Book { id: number; isbn: string; title: string; author: string; category: string; total_copies: number; available_copies: number; shelf_code: string; on_loan: number }
export interface LibraryTxn {
  id: number; book_id: number; book_title: string; borrower_member_id: number; borrower: string; borrower_role: string; issued_at: string; due_on: string;
  returned_at: string | null; days_overdue: number; fine_amount: number; fine_invoiced: boolean; status: "ISSUED" | "OVERDUE" | "RETURNED";
}

export type NoticePriority = "NORMAL" | "IMPORTANT" | "URGENT";
export interface Notice {
  id: number; title: string; body: string; category: string; priority: NoticePriority; pinned: boolean; state: "ACTIVE" | "EXPIRED" | "ARCHIVED";
  target_roles: string[]; target_batch_ids: number[]; audience: string; published_at: string | null; expires_at: string | null; attachment_url: string | null;
}

export interface InstitutionProfile { id: number; name: string; code: string; address: string; contact_phone: string; contact_email: string; logo_url: string; timezone: string; kind: string }
export interface Policies {
  academic_year: { id: number; label: string; start_date: string; end_date: string } | null; min_attendance_pct: number; approval_expense_limit: number; editable: boolean;
}
export interface CampusSettings { institution: InstitutionProfile; policies: Policies }

export interface AdminProfile {
  name: string; email: string; role: string; role_label: "Campus Admin" | "Campus Owner" | "Superadmin"; superadmin: boolean; jurisdiction: string;
  institution: { id: number; name: string }; phone: string; notifications: { email: boolean; push: boolean; digest: boolean } | null;
}

export interface ViewAsAccount { member_id: number; user_id: number; name: string; email: string; role: string; detail: string }
export interface ViewAsSession { id: number; admin: string; target: string; target_role: string; started_at: string | null; ended_at: string | null; open: boolean }
