/** Shift Roster & Substitutes (T2): the daily route crew board. When a primary
 * driver is On Leave / the vehicle is grounded, the manager assigns a standby
 * substitute driver to the trip (PATCH /transport/trips/{id}). */
import { useState } from "react";
import { toast } from "react-hot-toast";
import { useQueryClient } from "@tanstack/react-query";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { transportService, type TransportStaff, type TripLog } from "@/services/transportService";
import { CREW_STATUS_TONE } from "../transport-helpers";

export function ShiftRoster({
  trips,
  staff,
  routes,
  iid,
  canManage,
}: {
  trips: TripLog[];
  staff: TransportStaff[];
  routes: { id: number; name: string; primary_driver_id?: number | null }[];
  iid: number;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const [picking, setPicking] = useState<TripLog | null>(null);
  const [busy, setBusy] = useState(false);

  const driverName = (driverId?: number | null) => staff.find((s) => s.id === driverId)?.name ?? "—";
  const routeName = (routeId: number) => routes.find((r) => r.id === routeId)?.name ?? `Route ${routeId}`;
  const primaryOnLeave = (trip: TripLog) => {
    const driver = staff.find((s) => s.id === trip.driver_id);
    return driver ? driver.status === "ON_LEAVE" : false;
  };

  const assignSubstitute = async (trip: TripLog, driverId: number) => {
    setBusy(true);
    try {
      await transportService.updateTrip(iid, trip.id, {
        driver_id: driverId,
        is_substitute_driver: true,
      });
      toast.success("Substitute driver assigned");
      void qc.invalidateQueries({ queryKey: ["transport", "trips", iid] });
      setPicking(null);
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Could not assign");
    } finally {
      setBusy(false);
    }
  };

  const substitutes = staff.filter((s) => s.staff_role === "DRIVER" && s.status === "ACTIVE");

  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-600">
        Daily crew coverage per route. Trips flagged red need a substitute — the primary crew is on leave or the
        vehicle is in the garage.
      </p>
      <div className="campus-table-wrap overflow-x-auto rounded-lg border border-ink-900/10">
        <table className="campus-table w-full text-left text-sm">
          <thead>
            <tr>
              <th>Date</th>
              <th>Route</th>
              <th>Shift</th>
              <th>Driver</th>
              <th>Coverage</th>
              <th>Trip status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {trips.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center text-ink-500">
                  No trips on the board yet.
                </td>
              </tr>
            ) : null}
            {trips.slice(0, 12).map((trip) => {
              const needsCover = trip.needs_substitute_vehicle || primaryOnLeave(trip);
              return (
                <tr key={trip.id}>
                  <td>{trip.trip_date}</td>
                  <td className="font-medium text-ink-strong">{routeName(trip.route_id)}</td>
                  <td>{trip.shift}</td>
                  <td>
                    {driverName(trip.driver_id)}
                    {trip.is_substitute_driver ? (
                      <span className="ml-1 text-xs text-orange-600">(substitute)</span>
                    ) : null}
                  </td>
                  <td>
                    {needsCover ? (
                      <StatusBadge status="rejected" label="Needs substitute" />
                    ) : (
                      <StatusBadge status="approved" label="Covered" />
                    )}
                  </td>
                  <td>
                    <StatusBadge
                      status={
                        trip.status === "COMPLETED" ? "approved" : trip.status === "CANCELLED" ? "suspended" : "pending"
                      }
                      label={trip.status.replace("_", " ")}
                    />
                  </td>
                  <td>
                    {canManage && needsCover && trip.status !== "COMPLETED" ? (
                      <Button variant="outline" size="sm" onClick={() => setPicking(trip)}>
                        Assign substitute
                      </Button>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-2" aria-label="Standby drivers">
        <span className="text-xs text-ink-500">Standby pool:</span>
        {substitutes.length === 0 ? (
          <span className="text-xs text-ink-500">no active drivers available</span>
        ) : (
          substitutes.map((s) => (
            <StatusBadge key={s.id} status={CREW_STATUS_TONE[s.status]} label={s.name} />
          ))
        )}
      </div>

      {picking ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 p-4" role="dialog" aria-modal>
          <div className="w-full max-w-md rounded-2xl bg-white p-5" style={{ border: "1px solid #e4e7ec" }}>
            <h3 className="text-base font-semibold text-ink-strong">
              Substitute driver — {routeName(picking.route_id)} ({picking.shift})
            </h3>
            <div className="mt-3 space-y-1">
              {substitutes.length === 0 ? (
                <p className="text-sm text-ink-500">No active drivers available — mark a driver active first.</p>
              ) : (
                substitutes.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    disabled={busy}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-ink-900/5 disabled:opacity-50"
                    onClick={() => void assignSubstitute(picking, s.id)}
                  >
                    <span className="font-medium text-ink-strong">{s.name}</span>
                    <span className="text-xs text-ink-500">{s.license_number || "—"}</span>
                  </button>
                ))
              )}
            </div>
            <div className="mt-4 flex justify-end">
              <Button variant="outline" size="sm" onClick={() => setPicking(null)}>
                Cancel
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
