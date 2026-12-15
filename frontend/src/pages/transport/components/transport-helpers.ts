/** Shared display helpers for the Phase T2 transport pages. */
import type { ComplianceStatus, RouteShift, RouteStatus, VehicleStatus, CrewStatus } from "@/services/transportService";

export const SHIFT_LABEL: Record<RouteShift, string> = {
  MORNING: "Morning",
  EVENING: "Evening",
  BOTH: "Both shifts",
};

export const ROUTE_STATUS_TONE: Record<RouteStatus, string> = {
  ACTIVE: "approved",
  SUSPENDED: "pending",
  DRAFT: "neutral",
};

export const VEHICLE_STATUS_TONE: Record<VehicleStatus, string> = {
  ACTIVE: "approved",
  UNDER_MAINTENANCE: "rejected",
  IDLE: "neutral",
  RETIRED: "suspended",
};

export const CREW_STATUS_TONE: Record<CrewStatus, string> = {
  ACTIVE: "approved",
  ON_LEAVE: "pending",
  SUSPENDED: "rejected",
};

export const COMPLIANCE_TONE: Record<ComplianceStatus, string> = {
  VALID: "approved",
  EXPIRING_SOON: "pending",
  EXPIRED: "rejected",
  UNKNOWN: "neutral",
};

export const COMPLIANCE_LABEL: Record<ComplianceStatus, string> = {
  VALID: "Valid",
  EXPIRING_SOON: "Expiring ≤30d",
  EXPIRED: "Expired",
  UNKNOWN: "No document",
};

/** The worst compliance state across a vehicle's documents = its health. */
export function overallCompliance(docs: { computed_status: ComplianceStatus }[]): ComplianceStatus {
  if (!docs.length) return "UNKNOWN";
  const rank = ["VALID", "UNKNOWN", "EXPIRING_SOON", "EXPIRED"];
  return docs.reduce<ComplianceStatus>(
    (worst, d) => (rank.indexOf(d.computed_status) > rank.indexOf(worst) ? d.computed_status : worst),
    "VALID",
  );
}

/** Seat occupancy percentage, clamped for the progress bar. */
export function occupancyPct(occupied: number, capacity: number): number {
  if (capacity <= 0) return 0;
  return Math.min(100, Math.round((occupied / capacity) * 100));
}
