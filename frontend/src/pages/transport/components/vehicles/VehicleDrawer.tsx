/** Vehicle detail drawer (T2): specs, compliance documents with states,
 * assigned route, and the recent fuel/maintenance summaries. */
import { useQuery } from "@tanstack/react-query";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { transportService, type TransportVehicle } from "@/services/transportService";
import { COMPLIANCE_TONE, COMPLIANCE_LABEL, VEHICLE_STATUS_TONE } from "../transport-helpers";

export function VehicleDrawer({
  vehicle,
  routes,
  iid,
  onClose,
}: {
  vehicle: TransportVehicle | null;
  routes: { id: number; name: string; assigned_vehicle_id?: number | null }[];
  iid: number;
  onClose: () => void;
}) {
  const vehicleId = vehicle?.id ?? 0;
  const fuel = useQuery({
    queryKey: ["transport", "fuel", iid, vehicleId],
    queryFn: () => transportService.fuelHistory(iid, vehicleId),
    enabled: vehicleId > 0,
  });
  const tickets = useQuery({
    queryKey: ["transport", "tickets", iid],
    queryFn: () => transportService.tickets(iid),
    enabled: vehicleId > 0,
  });

  if (!vehicle) return null;
  const route = routes.find((r) => r.assigned_vehicle_id === vehicle.id);
  const vehicleTickets = (tickets.data ?? []).filter((t) => t.vehicle_id === vehicle.id).slice(0, 5);
  const lastFuel = (fuel.data ?? []).slice(-1)[0];

  return (
    <DetailDrawer open title={`Vehicle — ${vehicle.reg_number}`} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={VEHICLE_STATUS_TONE[vehicle.status] ?? "neutral"} label={vehicle.status.replace("_", " ")} />
          <StatusBadge status="neutral" label={vehicle.vehicle_type.replace("_", " ")} />
          <StatusBadge status="neutral" label={vehicle.fuel_type} />
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          <Spec label="Make / model" value={vehicle.make_model || "—"} />
          <Spec label="Seating capacity" value={String(vehicle.seating_capacity)} />
          <Spec label="GPS device" value={vehicle.gps_device_id || "—"} />
          <Spec label="Odometer" value={`${vehicle.current_odometer_km.toLocaleString("en-IN")} km`} />
          <Spec label="Assigned route" value={route?.name ?? "—"} />
          <Spec label="Vehicle code" value={vehicle.vehicle_code || "—"} />
        </dl>

        <section aria-label="Compliance documents" className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-400">Compliance documents</h4>
          {(vehicle.documents ?? []).map((d) => (
            <div key={d.id} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm" style={{ borderColor: "#e4e7ec" }}>
              <span>
                <span className="block font-medium text-ink-strong">{d.doc_type.replace("_", " ")}</span>
                <span className="block text-xs text-ink-500">
                  expires {d.expires_at}
                  {d.policy_number ? ` · ${d.policy_number}` : ""}
                </span>
              </span>
              <StatusBadge status={COMPLIANCE_TONE[d.computed_status]} label={COMPLIANCE_LABEL[d.computed_status]} />
            </div>
          ))}
          {(vehicle.documents ?? []).length === 0 ? <p className="text-sm text-ink-500">No documents recorded yet.</p> : null}
        </section>

        <section aria-label="Recent fuel" className="space-y-1">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-400">Last fuel entry</h4>
          {lastFuel ? (
            <p className="text-sm text-ink-700 tabular-nums">
              {lastFuel.fueled_on} · {lastFuel.liters} L · ₹{lastFuel.total_cost.toLocaleString("en-IN")}
              {lastFuel.km_per_liter != null ? ` · ${lastFuel.km_per_liter} km/L` : ""}
            </p>
          ) : (
            <p className="text-sm text-ink-500">No fuel entries yet.</p>
          )}
        </section>

        <section aria-label="Recent maintenance" className="space-y-1">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-400">Recent maintenance</h4>
          {vehicleTickets.length > 0 ? (
            <ul className="space-y-1 text-sm text-ink-700">
              {vehicleTickets.map((t) => (
                <li key={t.id} className="flex items-center justify-between">
                  <span>{t.title}</span>
                  <StatusBadge status={t.status === "COMPLETED" ? "approved" : t.status === "IN_GARAGE" ? "rejected" : "pending"} label={t.status.replace("_", " ")} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-500">No maintenance tickets.</p>
          )}
        </section>
      </div>
    </DetailDrawer>
  );
}

function Spec({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-400">{label}</dt>
      <dd className="font-medium text-ink-strong">{value}</dd>
    </div>
  );
}
