/** Teacher Resources — API shapes (rooms, bookings, library). */
export type RoomKind = "LAB" | "SMART_CLASSROOM" | "SEMINAR_HALL";
export const ROOM_KIND_LABELS: Record<RoomKind, string> = { LAB: "Lab", SMART_CLASSROOM: "Smart Classroom", SEMINAR_HALL: "Seminar Hall" };

export interface BookedRange { starts_at: string; ends_at: string; status: string }
export interface Room { id: number; name: string; kind: RoomKind; capacity: number; needs_approval: boolean; booked: BookedRange[] }
export interface RoomCheck { available: boolean; conflicts: BookedRange[] }

export type BookingStatus = "pending" | "approved" | "rejected" | "cancelled";
export interface RoomBooking {
  id: number; room_id: number; room_name: string; room_kind: RoomKind;
  starts_at: string; ends_at: string; purpose: string; status: BookingStatus; decision_note: string | null;
}
export interface BookingBody { room_id: number; starts_at: string; ends_at: string; purpose: string }

export interface Loan { id: number; book_title: string; author: string; issued_at: string; due_at: string; overdue: boolean; days_overdue: number }
export type ReservationStatus = "PENDING" | "READY" | "FULFILLED" | "REJECTED" | "CANCELLED";
export interface Reservation { id: number; book_title: string; author: string; note: string; status: ReservationStatus; staff_note: string | null; created_at: string }
export interface LibraryPayload { loans: Loan[]; reservations: Reservation[] }
export interface CatalogHit { book_title: string; author: string }
export interface ReserveBody { book_title: string; author?: string; note?: string }
