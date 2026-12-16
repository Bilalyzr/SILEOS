/**
 * transportService — the typed Phase T1 backbone for Campus OS Transport
 * Management (spec T1 §2/§3). Fleet/compliance/crew/trips/fuel/maintenance
 * adapters over `/institutions/{id}/transport/fleet|trips|maintenance|...`
 * plus the rider's own strictly-scoped view (`myRoute`).
 *
 * Status vocabularies mirror the backend models in
 * `app/models/campus_transport_fleet.py` — keep both in sync.
 */
import { api } from "../api/axios";

// -------------------------------------------------------------- shared types

export type RouteShift = "MORNING" | "EVENING" | "BOTH";
export type RouteStatus = "ACTIVE" | "SUSPENDED" | "DRAFT";
export type VehicleType = "BUS" | "MINI_BUS" | "VAN" | "CAR";
export type FuelType = "DIESEL" | "PETROL" | "CNG" | "EV";
export type VehicleStatus = "ACTIVE" | "UNDER_MAINTENANCE" | "IDLE" | "RETIRED";
export type ComplianceStatus = "VALID" | "EXPIRING_SOON" | "EXPIRED" | "UNKNOWN";
export type DocType = "INSURANCE" | "FITNESS_FC" | "PERMIT" | "PUC" | "ROAD_TAX";
export type CrewRole = "DRIVER" | "ATTENDANT";
export type CrewStatus = "ACTIVE" | "ON_LEAVE" | "SUSPENDED";
export type RiderType = "STUDENT" | "STAFF";
export type TripShift = "MORNING" | "EVENING";
export type TripStatus = "SCHEDULED" | "IN_TRANSIT" | "COMPLETED" | "DELAYED" | "CANCELLED";
export type IncidentType = "BREAKDOWN" | "TRAFFIC_DELAY" | "ACCIDENT" | "BEHAVIOR" | "ROUTE_DEVIATION";
export type Severity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type TicketType = "PREVENTIVE_SERVICE" | "BREAKDOWN_REPAIR" | "TYRE_BATTERY" | "INSPECTION";
export type TicketStatus = "OPEN" | "IN_GARAGE" | "COMPLETED";

export interface VehicleDocument {
  id: number;
  doc_type: DocType;
  policy_number: string;
  premium_cost?: number | null;
  issued_at?: string | null;
  expires_at: string;
  /** Backend-computed: VALID | EXPIRING_SOON (<=30d) | EXPIRED | UNKNOWN */
  computed_status: ComplianceStatus;
}

export interface TransportVehicle {
  id: number;
  reg_number: string;
  vehicle_code: string;
  vehicle_type: VehicleType;
  make_model: string;
  seating_capacity: number;
  fuel_type: FuelType;
  gps_device_id: string;
  current_odometer_km: number;
  asset_cost?: number | null;
  status: VehicleStatus;
  documents?: VehicleDocument[];
}

export interface TransportStaff {
  id: number;
  name: string;
  phone: string;
  staff_role: CrewRole;
  license_number: string;
  license_class: string;
  license_expires_at?: string | null;
  /** Backend-computed compliance state for the license. */
  license_status: ComplianceStatus;
  badge_number: string;
  police_verified: boolean;
  emergency_contact: string;
  monthly_salary?: number | null;
  status: CrewStatus;
}

export interface TripLog {
  id: number;
  route_id: number;
  trip_date: string;
  shift: TripShift;
  vehicle_id?: number | null;
  driver_id?: number | null;
  is_substitute_vehicle: boolean;
  is_substitute_driver: boolean;
  /** Set by the maintenance↔fleet sync when the vehicle is in the garage. */
  needs_substitute_vehicle: boolean;
  planned_departure: string;
  actual_departure: string;
  actual_arrival: string;
  start_odometer_km?: number | null;
  end_odometer_km?: number | null;
  riders_boarded_count: number;
  status: TripStatus;
}

export interface TripIncident {
  id: number;
  trip_id?: number | null;
  route_id: number;
  vehicle_id?: number | null;
  incident_type: IncidentType;
  severity: Severity;
  description: string;
  resolved: boolean;
}

export interface FuelEntry {
  id: number;
  fueled_on: string;
  odometer_km: number;
  liters: number;
  rate_per_liter: number;
  total_cost: number;
  receipt_ref: string;
  distance_since_last_km?: number | null;
  /** Auto-computed from consecutive odometer readings. */
  km_per_liter?: number | null;
}

export interface MaintenanceTicket {
  id: number;
  vehicle_id: number;
  reg_number: string;
  ticket_type: TicketType;
  title: string;
  vendor_name: string;
  estimated_cost?: number | null;
  actual_cost?: number | null;
  scheduled_date?: string | null;
  completed_date?: string | null;
  status: TicketStatus;
}

export interface RiderRouteView {
  allocated: boolean;
  pass: {
    pass_number: string;
    shift: string;
    started_on?: string | null;
    valid_to?: string | null;
    fee_zone_id?: number | null;
    fee_zone_name?: string | null;
    monthly_fee?: number | null;
  } | null;
  route: {
    id: number;
    name: string;
    route_code: string;
    shift: string;
    vehicle?: string | null;
    vehicle_status?: string | null;
    stop?: string | null;
    pickup_time: string;
    drop_time: string;
    stops?: { sequence: number; name: string; pickup_time: string; drop_time: string; landmark: string }[];
    crew?: {
      driver?: { name: string; phone: string } | null;
      attendant?: { name: string; phone: string } | null;
    } | null;
  } | null;
  today_trips: { trip_date: string; shift: string; status: string; needs_substitute_vehicle: boolean }[];
  notices: { incident_type: string; severity: string; description: string }[];
}

// ----------------------------------------------------------------- adapters

const root = (institutionId: number) => `/institutions/${institutionId}/transport`;

export const transportService = {
  // Fleet — read: management + finance; writes: management only (server-side).
  vehicles: async (institutionId: number) =>
    (await api.get<TransportVehicle[]>(`${root(institutionId)}/fleet/vehicles`)).data,
  createVehicle: async (institutionId: number, data: Partial<TransportVehicle>) =>
    (await api.post<TransportVehicle>(`${root(institutionId)}/fleet/vehicles`, data)).data,
  updateVehicle: async (institutionId: number, vehicleId: number, data: Partial<TransportVehicle>) =>
    (await api.patch<TransportVehicle>(`${root(institutionId)}/fleet/vehicles/${vehicleId}`, data)).data,
  addVehicleDocument: async (
    institutionId: number,
    vehicleId: number,
    data: { doc_type: DocType; policy_number?: string; issued_at?: string; expires_at: string },
  ) =>
    (
      await api.post<VehicleDocument>(
        `${root(institutionId)}/fleet/vehicles/${vehicleId}/documents`,
        data,
      )
    ).data,

  // Crew
  staff: async (institutionId: number, staffRole?: CrewRole) =>
    (await api.get<TransportStaff[]>(`${root(institutionId)}/fleet/staff`, { params: { staff_role: staffRole } })).data,
  createStaff: async (institutionId: number, data: Partial<TransportStaff>) =>
    (await api.post<TransportStaff>(`${root(institutionId)}/fleet/staff`, data)).data,
  updateStaff: async (institutionId: number, staffId: number, data: Partial<TransportStaff>) =>
    (await api.patch<TransportStaff>(`${root(institutionId)}/fleet/staff/${staffId}`, data)).data,

  // Allocation transfer (atomic route/stop swap, capacity-checked server-side)
  transferAllocation: async (
    institutionId: number,
    assignmentId: number,
    data: { route_id: number; stop_id: number; shift?: TripShift },
  ) =>
    (
      await api.post<Record<string, unknown>>(
        `${root(institutionId)}/assignments/${assignmentId}/transfer`,
        data,
      )
    ).data,

  // Daily trips + incidents
  trips: async (institutionId: number, day?: string) =>
    (await api.get<TripLog[]>(`${root(institutionId)}/trips`, { params: { day } })).data,
  generateTrips: async (institutionId: number, tripDate: string, shift: "MORNING" | "EVENING") =>
    (
      await api.post<{ created: number; skipped: number }>(`${root(institutionId)}/trips/generate`, {
        trip_date: tripDate,
        shift,
      })
    ).data,
  createTrip: async (institutionId: number, data: { route_id: number; trip_date: string; shift: TripShift; vehicle_id?: number; driver_id?: number; planned_departure?: string }) =>
    (await api.post<TripLog>(`${root(institutionId)}/trips`, data)).data,
  updateTrip: async (institutionId: number, tripId: number, data: Partial<TripLog>) =>
    (await api.patch<TripLog>(`${root(institutionId)}/trips/${tripId}`, data)).data,
  incidents: async (institutionId: number, resolved: "all" | "open" | "resolved" = "all") =>
    (await api.get<TripIncidentRow[]>(`${root(institutionId)}/incidents`, { params: { resolved } })).data,
  createIncident: async (
    institutionId: number,
    data: { trip_id?: number; route_id: number; vehicle_id?: number; incident_type: IncidentType; severity: Severity; description?: string },
  ) => (await api.post<TripIncident>(`${root(institutionId)}/incidents`, data)).data,
  resolveIncident: async (institutionId: number, incidentId: number, notes = "") =>
    (
      await api.post<{ id: number; resolved: boolean }>(
        `${root(institutionId)}/incidents/${incidentId}/resolve`,
        null,
        { params: { notes } },
      )
    ).data,

  // Fuel + maintenance
  fuelLogsAll: async (institutionId: number) =>
    (await api.get<FuelLogRow[]>(`${root(institutionId)}/fleet/fuel`)).data,
  fleetCosts: async (institutionId: number) =>
    (await api.get<VehicleCostRow[]>(`${root(institutionId)}/fleet/costs`)).data,
  fuelHistory: async (institutionId: number, vehicleId: number) =>
    (await api.get<FuelEntry[]>(`${root(institutionId)}/vehicles/${vehicleId}/fuel`)).data,
  addFuel: async (
    institutionId: number,
    vehicleId: number,
    data: { fueled_on: string; odometer_km: number; liters: number; rate_per_liter: number; total_cost: number; receipt_ref?: string },
  ) => (await api.post<FuelEntry>(`${root(institutionId)}/vehicles/${vehicleId}/fuel`, data)).data,
  tickets: async (institutionId: number) =>
    (await api.get<MaintenanceTicket[]>(`${root(institutionId)}/maintenance`)).data,
  createTicket: async (institutionId: number, data: { vehicle_id: number; ticket_type: TicketType; title: string; vendor_name?: string; estimated_cost?: number; scheduled_date?: string }) =>
    (await api.post<{ id: number; status: string }>(`${root(institutionId)}/maintenance`, data)).data,
  updateTicket: async (institutionId: number, ticketId: number, data: Partial<MaintenanceTicket>) =>
    (
      await api.patch<{ id: number; status: string; vehicle_status?: VehicleStatus }>(
        `${root(institutionId)}/maintenance/${ticketId}`,
        data,
      )
    ).data,

  // Riders & passes (T3)
  assignments: async (institutionId: number, status = "active", routeId?: number) =>
    (
      await api.get<RiderAllocation[]>(`${root(institutionId)}/assignments`, {
        params: { status, route_id: routeId },
      })
    ).data,

  // Routes & stops (T2): the operational core lives in campus-transport.ts
  // (routes/createRoute/updateRoute accept the full T1 payload incl. stops).
  routeDetails: async (institutionId: number) =>
    (await api.get<TransportRouteDetail[]>(`${root(institutionId)}/routes`)).data,
  updateRouteStops: async (institutionId: number, routeId: number, data: Partial<RouteInput>) =>
    (await api.patch<TransportRouteDetail>(`${root(institutionId)}/routes/${routeId}`, data)).data,

  feeZones: async (institutionId: number) =>
    (await api.get<FeeZone[]>(`${root(institutionId)}/fleet/fee-zones`)).data,
  createFeeZone: async (institutionId: number, data: { name: string; monthly_fee: number }) =>
    (await api.post<FeeZone>(`${root(institutionId)}/fleet/fee-zones`, data)).data,
  updateFeeZone: async (institutionId: number, zoneId: number, data: { name?: string; monthly_fee?: number }) =>
    (await api.patch<FeeZone>(`${root(institutionId)}/fleet/fee-zones/${zoneId}`, data)).data,

  // Rider (camp_student): strictly own pass / route / delay notices
  myRoute: async (institutionId: number) =>
    (await api.get<RiderRouteView>(`${root(institutionId)}/my-route`)).data,
};

// ------------------------------------------------- T2: routes/stops/zones

export interface RouteStop {
  id: number;
  sequence: number;
  name: string;
  pickup_time: string;
  drop_time: string;
  landmark: string;
  distance_from_campus_km?: number | null;
  fee_zone_id?: number | null;
  monthly_fee?: number | null;
}

export interface TransportRouteDetail {
  id: number;
  name: string;
  vehicle_number: string;
  driver_name: string;
  driver_phone: string;
  capacity: number;
  occupied: number;
  fee_amount?: number | null;
  currency: string;
  active: boolean;
  route_code: string;
  shift: RouteShift;
  start_point: string;
  end_point: string;
  total_distance_km?: number | null;
  estimated_minutes?: number | null;
  assigned_vehicle_id?: number | null;
  primary_driver_id?: number | null;
  attendant_id?: number | null;
  route_status: RouteStatus;
  stops: RouteStop[];
}

export interface StopInput {
  name: string;
  pickup_time?: string;
  drop_time?: string;
  landmark?: string;
  distance_from_campus_km?: number | null;
  fee_zone_id?: number | null;
  monthly_fee?: number | null;
}

export interface RouteInput {
  name: string;
  vehicle_number?: string;
  driver_name?: string;
  driver_phone?: string;
  capacity?: number;
  fee_amount?: number | null;
  route_code?: string;
  shift?: RouteShift;
  start_point?: string;
  end_point?: string;
  total_distance_km?: number | null;
  estimated_minutes?: number | null;
  assigned_vehicle_id?: number | null;
  primary_driver_id?: number | null;
  attendant_id?: number | null;
  route_status?: RouteStatus;
  stops?: StopInput[];
}

export interface FeeZone {
  id: number;
  name: string;
  monthly_fee: number;
  currency: string;
}

// ------------------------------------------------- T3: riders, passes, trips

export interface RiderAllocation {
  id: number;
  route_id: number;
  route_name?: string | null;
  route_code: string;
  stop_id: number;
  stop_name?: string | null;
  pickup_time: string;
  drop_time: string;
  member_id: number;
  student_name: string;
  fee_assignment_id?: number | null;
  status: string;
  started_on: string;
  ended_on?: string | null;
  pass_number: string;
  shift: string;
  valid_to?: string | null;
  fee_zone_id?: number | null;
  /** Read-only Finance badge: paid | due | unbilled */
  fee_status?: string;
}

export interface BusPass {
  pass_number: string;
  rider_name: string;
  rider_id: number;
  route_code: string;
  route_name?: string | null;
  stop_name?: string | null;
  pickup_time: string;
  shift: string;
  started_on: string;
  valid_to?: string | null;
}

export interface TripIncidentRow {
  id: number;
  trip_id?: number | null;
  route_id: number;
  route_name: string;
  vehicle_id?: number | null;
  incident_type: string;
  severity: string;
  description: string;
  resolved: boolean;
  resolution_notes: string;
}

// ------------------------------------------------- T4: fuel ops + fleet costs

export interface FuelLogRow {
  id: number;
  vehicle_id: number;
  reg_number: string;
  fueled_on: string;
  odometer_km: number;
  liters: number;
  rate_per_liter: number;
  total_cost: number;
  receipt_ref: string;
  distance_since_last_km?: number | null;
  km_per_liter?: number | null;
}

export interface VehicleCostRow {
  vehicle_id: number;
  reg_number: string;
  vehicle_type: string;
  status: string;
  asset_cost?: number | null;
  insurance_cost: number;
  fuel_cost: number;
  maintenance_cost: number;
  total_cost: number;
  fuel_liters: number;
  tracked_distance_km?: number | null;
  avg_km_per_liter?: number | null;
  open_tickets: number;
  cost_per_km?: number | null;
}
