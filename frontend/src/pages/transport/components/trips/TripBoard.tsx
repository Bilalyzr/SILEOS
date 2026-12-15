/** Live Dispatch Board (T3): date + shift control bar, "Generate today's
 * trips", per-route trip rows with start/boarding/complete/delay actions. */
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { AlertTriangle, ClipboardCheck, Flag, PlayCircle, CheckCircle2, Zap } from "lucide-react";
import type { TripLog, TransportStaff, TransportVehicle } from "@/services/transportService";

const TRIP_TONE: Record<string, string> = {
  SCHEDULED: "pending",
  IN_TRANSIT: "pending",
  COMPLETED: "approved",
  DELAYED: "rejected",
  CANCELLED: "suspended",
};

export function TripBoard({
  trips,
  vehicles,
  staff,
  routes,
  canManage,
  onStart,
  onBoarding,
  onComplete,
  onDelay,
}: {
  trips: TripLog[];
  vehicles: TransportVehicle[];
  staff: TransportStaff[];
  routes: { id: number; name: string; route_code: string }[];
  canManage: boolean;
  onStart: (trip: TripLog) => void;
  onBoarding: (trip: TripLog) => void;
  onComplete: (trip: TripLog) => void;
  onDelay: (trip: TripLog) => void;
}) {
  const routeLabel = (routeId: number) => {
    const r = routes.find((x) => x.id === routeId);
    return r ? `${r.route_code || ""} ${r.name}`.trim() : `Route ${routeId}`;
  };
  const vehicle = (vehicleId?: number | null) => vehicles.find((v) => v.id === vehicleId) ?? null;
  const driverName = (driverId?: number | null) => staff.find((s) => s.id === driverId)?.name ?? "—";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status="neutral" label={`${trips.length} trips on the board`} />
        <span className="text-xs text-ink-500">
          {trips.filter((t) => t.needs_substitute_vehicle).length} need a substitute vehicle
        </span>
      </div>

      {trips.length === 0 ? (
        <div className="rounded-xl border p-6 text-center text-sm text-ink-500" style={{ borderColor: "#e4e7ec" }}>
          No trips for this date and shift yet — use <strong>Generate today's trips</strong> to populate the board.
        </div>
      ) : null}

      {trips.map((trip) => {
        const v = vehicle(trip.vehicle_id);
        const grounded = v?.status === "UNDER_MAINTENANCE";
        return (
          <div key={trip.id} className="rounded-xl border p-3" style={{ borderColor: "#e4e7ec", background: "#fff" }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-medium text-ink-strong">
                  {routeLabel(trip.route_id)}
                  <span className="ml-2 text-xs font-normal text-ink-500">{trip.shift}</span>
                </p>
                <p className="text-xs text-ink-500">
                  {v ? `${v.reg_number} · ${v.seating_capacity} seats` : "no vehicle assigned"}
                  {trip.is_substitute_vehicle ? " · substitute bus" : ""}
                  <span className="mx-1">·</span>
                  {driverName(trip.driver_id)}
                  {trip.is_substitute_driver ? " (substitute driver)" : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {trip.needs_substitute_vehicle || grounded ? (
                  <StatusBadge status="rejected" label="Vehicle grounded — substitute needed" />
                ) : null}
                <StatusBadge status={TRIP_TONE[trip.status] ?? "neutral"} label={trip.status.replace("_", " ")} />
              </div>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-xs text-ink-600 md:grid-cols-4">
              <span>Departed: <span className="tabular-nums text-ink-800">{trip.actual_departure || "—"}</span></span>
              <span>Arrived: <span className="tabular-nums text-ink-800">{trip.actual_arrival || "—"}</span></span>
              <span>Boarded: <span className="tabular-nums text-ink-800">{trip.riders_boarded_count}</span></span>
              <span>
                Distance:{" "}
                <span className="tabular-nums text-ink-800">
                  {trip.start_odometer_km != null && trip.end_odometer_km != null
                    ? `${trip.end_odometer_km - trip.start_odometer_km} km`
                    : "—"}
                </span>
              </span>
            </div>

            {canManage ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {trip.status === "SCHEDULED" ? (
                  <Button variant="outline" size="sm" onClick={() => onStart(trip)}>
                    <PlayCircle size={13} /> Start trip
                  </Button>
                ) : null}
                {trip.status === "IN_TRANSIT" || trip.status === "DELAYED" ? (
                  <Button variant="outline" size="sm" onClick={() => onBoarding(trip)}>
                    <ClipboardCheck size={13} /> Record boarding
                  </Button>
                ) : null}
                {trip.status === "IN_TRANSIT" || trip.status === "DELAYED" ? (
                  <Button variant="outline" size="sm" onClick={() => onComplete(trip)}>
                    <CheckCircle2 size={13} /> Complete trip
                  </Button>
                ) : null}
                {trip.status !== "COMPLETED" && trip.status !== "CANCELLED" ? (
                  <Button variant="outline" size="sm" onClick={() => onDelay(trip)}>
                    <Flag size={13} /> Log delay / breakdown
                  </Button>
                ) : null}
                {grounded && canManage ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-red-600">
                    <AlertTriangle size={13} /> assign a substitute from the Shift roster
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
        );
      })}

      <div className="flex justify-end">
        <span className="inline-flex items-center gap-1 text-xs text-ink-400">
          <Zap size={12} /> board refreshes with the date and shift selectors above
        </span>
      </div>
    </div>
  );
}
