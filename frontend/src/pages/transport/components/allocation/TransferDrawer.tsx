/** Atomic Route/Stop Transfer drawer (T3 tab 3): old vs new seat check and the
 * fee-zone change preview before committing the swap. */
import { useState } from "react";
import { toast } from "react-hot-toast";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { Button } from "@/components/ui/button";
import { transportService, type FeeZone, type RiderAllocation, type TransportRouteDetail } from "@/services/transportService";
import { occupancyPct } from "../transport-helpers";

export function TransferDrawer({
  iid,
  rider,
  routes,
  feeZones,
  open,
  onClose,
  onTransferred,
}: {
  iid: number;
  rider: RiderAllocation | null;
  routes: TransportRouteDetail[];
  feeZones: FeeZone[];
  open: boolean;
  onClose: () => void;
  onTransferred: () => void;
}) {
  const [routeId, setRouteId] = useState("");
  const [stopId, setStopId] = useState("");
  const [pending, setPending] = useState(false);

  const currentRoute = routes.find((r) => r.id === rider?.route_id) ?? null;
  const target = routes.find((r) => String(r.id) === routeId) ?? null;
  const stop = target?.stops.find((s) => String(s.id) === stopId) ?? null;
  const oldZone = feeZones.find((z) => z.id === rider?.fee_zone_id);
  const newZone = feeZones.find((z) => z.id === stop?.fee_zone_id);
  const remaining = target ? target.capacity - target.occupied : 0;
  const full = target ? remaining <= 0 : false;

  const submit = async () => {
    if (!rider || !target || !stop) {
      toast.error("Pick the target route and stop");
      return;
    }
    if (full) {
      toast.error("Target route is full");
      return;
    }
    setPending(true);
    try {
      await transportService.transferAllocation(iid, rider.id, {
        route_id: target.id,
        stop_id: stop.id,
      });
      toast.success("Rider transferred");
      onTransferred();
      onClose();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Could not transfer");
    } finally {
      setPending(false);
    }
  };

  return (
    <DetailDrawer
      open={open}
      title={`Transfer — ${rider?.student_name ?? ""}`}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" disabled={pending || full || !target || !stop} onClick={() => void submit()}>
            {pending ? "Transferring…" : "Transfer rider"}
          </Button>
        </div>
      }
    >
      <div className="space-y-4 text-sm">
        <div className="rounded-xl border p-3" style={{ borderColor: "#e4e7ec" }}>
          <p className="text-xs uppercase tracking-wider text-ink-400">Current</p>
          <p className="mt-1 font-medium text-ink-strong">
            {currentRoute?.route_code || rider?.route_name} · {rider?.stop_name}
          </p>
          <p className="text-xs text-ink-500">
            Zone: {oldZone ? `${oldZone.name} · ₹${oldZone.monthly_fee}/mo` : "—"}
          </p>
        </div>

        <label className="block text-xs text-ink-600">
          <span className="mb-1 block">Target route</span>
          <select
            value={routeId}
            aria-label="Target route"
            className="w-full rounded-lg px-3 py-2 text-sm"
            style={{ border: "1px solid #e4e7ec" }}
            onChange={(e) => {
              setRouteId(e.target.value);
              setStopId("");
            }}
          >
            <option value="">— pick a route —</option>
            {routes
              .filter((r) => r.id !== rider?.route_id)
              .map((r) => (
                <option key={r.id} value={r.id} disabled={r.capacity - r.occupied <= 0}>
                  {r.route_code || r.name} · {r.capacity - r.occupied} seats free
                </option>
              ))}
          </select>
        </label>

        {target ? (
          <div className="rounded-xl border p-3" style={{ borderColor: "#e4e7ec" }}>
            <div className="flex items-center justify-between">
              <span className="text-ink-600">Target seat check</span>
              <span className={`tabular-nums font-medium ${full ? "text-red-600" : "text-ink-strong"}`}>
                {target.occupied + 1} / {target.capacity} after move
              </span>
            </div>
            <div className="mt-1.5 h-1.5 rounded-full bg-ink-900/10">
              <div
                className="h-1.5 rounded-full bg-emerald-500"
                style={{ width: `${occupancyPct(target.occupied + 1, target.capacity)}%` }}
              />
            </div>
          </div>
        ) : null}

        <label className="block text-xs text-ink-600">
          <span className="mb-1 block">Boarding stop</span>
          <select
            value={stopId}
            aria-label="Target stop"
            className="w-full rounded-lg px-3 py-2 text-sm"
            style={{ border: "1px solid #e4e7ec" }}
            onChange={(e) => setStopId(e.target.value)}
            disabled={!target}
          >
            <option value="">— pick a stop —</option>
            {(target?.stops ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.sequence}. {s.name}
              </option>
            ))}
          </select>
        </label>

        {stop ? (
          <div className="rounded-xl border p-3" style={{ borderColor: "#e4e7ec" }}>
            <p className="text-xs uppercase tracking-wider text-ink-400">Fee zone change</p>
            <p className="mt-1 text-ink-strong">
              {oldZone?.name ?? "—"} → <span className="font-medium">{newZone?.name ?? "—"}</span>
            </p>
            <p className="text-xs text-ink-500">
              {newZone ? `New slab ₹${newZone.monthly_fee.toLocaleString("en-IN")}/mo` : "Slab follows the stop's zone"}
            </p>
          </div>
        ) : null}
      </div>
    </DetailDrawer>
  );
}
