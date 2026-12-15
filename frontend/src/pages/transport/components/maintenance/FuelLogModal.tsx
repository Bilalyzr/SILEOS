/** Log Fuel Entry modal (T4): vehicle selector showing the last recorded
 * odometer, odometer >= last (client mirror of the 409 guard), liters ×
 * rate auto-computing the total cost, receipt reference. */
import { useMemo, useState } from "react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { transportService, type TransportVehicle } from "@/services/transportService";
import { todayIso } from "../trip-helpers";

export function FuelLogModal({
  iid,
  vehicles,
  open,
  onClose,
  onLogged,
}: {
  iid: number;
  vehicles: TransportVehicle[];
  open: boolean;
  onClose: () => void;
  onLogged: () => void;
}) {
  const [vehicleId, setVehicleId] = useState("");
  const [date, setDate] = useState(todayIso());
  const [odometer, setOdometer] = useState("");
  const [liters, setLiters] = useState("");
  const [rate, setRate] = useState("");
  const [receipt, setReceipt] = useState("");
  const [pending, setPending] = useState(false);

  const vehicle = vehicles.find((v) => String(v.id) === vehicleId) ?? null;
  const lastOdo = vehicle?.current_odometer_km ?? null;
  const total = useMemo(() => {
    const l = Number(liters);
    const r = Number(rate);
    return l > 0 && r > 0 ? l * r : null;
  }, [liters, rate]);
  const backwards = vehicle != null && odometer !== "" && Number(odometer) < (lastOdo ?? 0);

  const submit = async () => {
    if (!vehicle) {
      toast.error("Pick the vehicle");
      return;
    }
    if (backwards) {
      toast.error("Odometer readings may never go backwards");
      return;
    }
    setPending(true);
    try {
      await transportService.addFuel(iid, vehicle.id, {
        fueled_on: date,
        odometer_km: Number(odometer),
        liters: Number(liters),
        rate_per_liter: Number(rate),
        total_cost: Number(total ?? 0),
        receipt_ref: receipt,
      });
      toast.success("Fuel entry logged");
      onLogged();
      onClose();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Could not log fuel");
    } finally {
      setPending(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 p-4" role="dialog" aria-modal>
      <div className="w-full max-w-md rounded-2xl bg-white p-5" style={{ border: "1px solid #e4e7ec" }}>
        <h3 className="text-base font-semibold text-ink-strong">Log fuel entry</h3>
        <div className="mt-4 space-y-3">
          <Field label="Vehicle">
            <select
              value={vehicleId}
              aria-label="Vehicle"
              className="w-full rounded-lg px-3 py-2 text-sm"
              style={{ border: "1px solid #e4e7ec" }}
              onChange={(e) => {
                setVehicleId(e.target.value);
                setOdometer("");
              }}
            >
              <option value="">— pick a vehicle —</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.reg_number} · odometer {v.current_odometer_km.toLocaleString("en-IN")} km
                </option>
              ))}
            </select>
          </Field>
          {vehicle ? (
            <p className="text-xs text-ink-500 tabular-nums">
              Last recorded odometer: {lastOdo?.toLocaleString("en-IN")} km
            </p>
          ) : null}
          <Field label="Date">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="New odometer (km)">
            <Input type="number" value={odometer} onChange={(e) => setOdometer(e.target.value)} aria-invalid={backwards} />
          </Field>
          {backwards ? <p className="text-xs text-red-600">Must be ≥ the last recorded odometer.</p> : null}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Liters">
              <Input type="number" value={liters} onChange={(e) => setLiters(e.target.value)} />
            </Field>
            <Field label="Rate / liter (₹)">
              <Input type="number" value={rate} onChange={(e) => setRate(e.target.value)} />
            </Field>
          </div>
          <p className="text-sm text-ink-700 tabular-nums">
            Total cost: <strong>{total != null ? `₹${total.toLocaleString("en-IN", { maximumFractionDigits: 2 })}` : "—"}</strong>
          </p>
          <Field label="Receipt / bill ref">
            <Input value={receipt} onChange={(e) => setReceipt(e.target.value)} placeholder="HSDL-2026-118" />
          </Field>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" disabled={pending || backwards} onClick={() => void submit()}>
            {pending ? "Saving…" : "Log entry"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-xs text-ink-600">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}
