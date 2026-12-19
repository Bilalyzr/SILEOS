/** Teacher Resources — query keys and API calls. */
import { api } from "@/api/axios";
import type { BookingBody, CatalogHit, LibraryPayload, Room, RoomBooking, RoomCheck, RoomKind, ReserveBody, Reservation } from "./resources-types";

const root = (iid: number) => `/institutions/${iid}/teacher`;
export const keys = {
  rooms: (iid: number, kind: string, day: string) => ["teacher-rooms", iid, kind, day] as const,
  roomsAll: (iid: number) => ["teacher-rooms", iid] as const,
  bookings: (iid: number) => ["teacher-room-bookings", iid] as const,
  library: (iid: number) => ["teacher-library", iid] as const,
  catalog: (iid: number, q: string) => ["teacher-library-catalog", iid, q] as const,
};
const list = <T>(data: unknown): T[] => (Array.isArray(data) ? (data as T[]) : []);

export const fetchRooms = async (iid: number, kind: RoomKind | "", day: string) =>
  list<Room>((await api.get(`${root(iid)}/rooms`, { params: { ...(kind ? { kind } : {}), day } })).data);
export const checkRoom = async (iid: number, roomId: number, startsAt: string, endsAt: string) =>
  (await api.get<RoomCheck>(`${root(iid)}/rooms/check`, { params: { room_id: roomId, starts_at: startsAt, ends_at: endsAt } })).data;
export const fetchBookings = async (iid: number) => list<RoomBooking>((await api.get(`${root(iid)}/room-bookings`)).data);
export const createBooking = async (iid: number, body: BookingBody) => (await api.post<RoomBooking>(`${root(iid)}/room-bookings`, body)).data;
export const cancelBooking = async (iid: number, id: number) => (await api.post<RoomBooking>(`${root(iid)}/room-bookings/${id}/cancel`)).data;

export const fetchLibrary = async (iid: number): Promise<LibraryPayload> => {
  const d = (await api.get<Partial<LibraryPayload>>(`${root(iid)}/library`)).data;
  return { loans: list(d?.loans), reservations: list(d?.reservations) };
};
export const searchCatalog = async (iid: number, q: string) => list<CatalogHit>((await api.get(`${root(iid)}/library/catalog`, { params: { q } })).data);
export const reserveBook = async (iid: number, body: ReserveBody) => (await api.post<Reservation>(`${root(iid)}/library/reservations`, body)).data;
export const cancelReservation = async (iid: number, id: number) => (await api.post<Reservation>(`${root(iid)}/library/reservations/${id}/cancel`)).data;
