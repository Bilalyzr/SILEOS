/** Trip action modals (T3): Start (departure + start odometer), Record
 * boarding (boarded count), Complete (arrival + end odometer with the auto
 * distance readout), Delay/Breakdown (linked incident with severity). */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Severity, TripLog } from "@/services/transportService";

export interface TripFormState {
  mode: "start" | "boarding" | "complete" | "delay";
  trip: TripLog;
}

export function TripActionModal({
  state,
  pending,
  onSubmit,
  onClose,
}: {
  state: TripFormState | null;
  pending: boolean;
  onSubmit: (payload: Record<string, unknown>, incident?: { type: string; severity: Severity; description: string }) => Promise<void>;
  onClose: () => void;
}) {
  const [departure, setDeparture] = useState("");
  const [arrival, setArrival] = useState("");
  const [startOdo, setStartOdo] = useState("");
  const [endOdo, setEndOdo] = useState("");
  const [boarded, setBoarded] = useState("");
  const [incidentType, setIncidentType] = useState("TRAFFIC_DELAY");
  const [severity, setSeverity] = useState<Severity>("LOW");
  const [description, setDescription] = useState("");

  if (!state) return null;
  const { mode, trip } = state;

  const submit = async () => {
    if (mode === "start") {
      await onSubmit(
        { actual_departure: departure, start_odometer_km: startOdo ? Number(startOdo) : null, status: "IN_TRANSIT" },
      );
    } else if (mode === "boarding") {
      await onSubmit({ riders_boarded_count: Number(boarded || 0) });
    } else if (mode === "complete") {
      await onSubmit({ actual_arrival: arrival, end_odometer_km: endOdo ? Number(endOdo) : null, status: "COMPLETED" });
    } else {
      await onSubmit(
        { status: "DELAYED" },
        { type: incidentType, severity, description },
      );
    }
    onClose();
  };

  const titles: Record<typeof mode, string> = {
    start: `Start trip — departure time & start odometer`,
    boarding: `Record boarding — riders on board`,
    complete: `Complete trip — arrival & end odometer`,
    delay: `Log delay / breakdown`,
  };
  const distance =
    mode === "complete" && trip.start_odometer_km != null && endOdo
      ? Math.max(0, Number(endOdo) - trip.start_odometer_km)
      : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 p-4" role="dialog" aria-modal>
      <div className="w-full max-w-md rounded-2xl bg-white p-5" style={{ border: "1px solid #e4e7ec" }}>
        <h3 className="text-base font-semibold text-ink-strong">{titles[mode]}</h3>
        <p className="mt-1 text-xs text-ink-500">
          {trip.shift} · trip #{trip.id} · route {trip.route_id}
        </p>
        <div className="mt-4 space-y-3">
          {mode === "start" ? (
            <>
              <Field label="Actual departure (HH:MM)">
                <Input value={departure} onChange={(e) => setDeparture(e.target.value)} placeholder="07:35" />
              </Field>
              <Field label="Start odometer (km)">
                <Input type="number" value={startOdo} onChange={(e) => setStartOdo(e.target.value)} />
              </Field>
            </>
          ) : null}
          {mode === "boarding" ? (
            <Field label="Riders boarded (actual)">
              <Input type="number" value={boarded} onChange={(e) => setBoarded(e.target.value)} />
            </Field>
          ) : null}
          {mode === "complete" ? (
            <>
              <Field label="Actual arrival (HH:MM)">
                <Input value={arrival} onChange={(e) => setArrival(e.target.value)} placeholder="08:20" />
              </Field>
              <Field label="End odometer (km)">
                <Input type="number" value={endOdo} onChange={(e) => setEndOdo(e.target.value)} />
              </Field>
              {distance != null ? (
                <p className="text-xs text-ink-500 tabular-nums">Trip distance: {distance} km</p>
              ) : null}
            </>
          ) : null}
          {mode === "delay" ? (
            <>
              <Field label="Type">
                <select
                  value={incidentType}
                  aria-label="Incident type"
                  className="w-full rounded-lg px-3 py-2 text-sm"
                  style={{ border: "1px solid #e4e7ec" }}
                  onChange={(e) => setIncidentType(e.target.value)}
                >
                  {["BREAKDOWN", "TRAFFIC_DELAY", "ACCIDENT", "BEHAVIOR", "ROUTE_DEVIATION"].map((t) => (
                    <option key={t} value={t}>
                      {t.replace("_", " ")}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Severity">
                <select
                  value={severity}
                  aria-label="Severity"
                  className="w-full rounded-lg px-3 py-2 text-sm"
                  style={{ border: "1px solid #e4e7ec" }}
                  onChange={(e) => setSeverity(e.target.value as Severity)}
                >
                  {["LOW", "MEDIUM", "HIGH", "CRITICAL"].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Description">
                <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What happened?" />
              </Field>
            </>
          ) : null}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" disabled={pending} onClick={() => void submit()}>
            {pending ? "Saving…" : mode === "delay" ? "Log incident" : "Save"}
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
