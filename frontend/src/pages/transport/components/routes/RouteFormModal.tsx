/** Create / Edit Route modal (T2): identity, shift, endpoints, distance,
 * vehicle + crew assignment. Wrapped in PermissionGate at the page level.
 * Stops are managed separately in the timeline drawer. */
import { useState } from "react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { RouteInput, TransportRouteDetail, TransportStaff, TransportVehicle } from "@/services/transportService";

const GLASS: React.CSSProperties = {
  background: "#fff",
  border: "1px solid #e4e7ec",
  borderRadius: 14,
  boxShadow: "0 8px 30px #1018281a",
};

export function RouteFormModal({
  open,
  editing,
  vehicles,
  drivers,
  onClose,
  onSubmit,
}: {
  open: boolean;
  editing: TransportRouteDetail | null;
  vehicles: TransportVehicle[];
  drivers: TransportStaff[];
  onClose: () => void;
  onSubmit: (payload: RouteInput, routeId?: number) => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [form, setForm] = useState<RouteInput>(() => seed(editing));
  // Re-seed whenever the modal is opened for a different route.
  const [seededFor, setSeededFor] = useState<number | "new" | null>(null);
  const wantSeed = editing ? editing.id : "new";
  if (open && seededFor !== wantSeed) {
    setForm(seed(editing));
    setSeededFor(wantSeed);
  }
  if (!open) return null;

  const set = (patch: Partial<RouteInput>) => setForm((f) => ({ ...f, ...patch }));

  const submit = async () => {
    if (!form.name?.trim()) {
      toast.error("Route name is required");
      return;
    }
    setPending(true);
    try {
      await onSubmit(form, editing?.id);
      onClose();
    } catch (e: unknown) {
      const detail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(detail ?? "Could not save the route");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 p-4" role="dialog" aria-modal>
      <div className="w-full max-w-2xl rounded-2xl p-5" style={GLASS}>
        <h3 className="text-base font-semibold text-ink-strong">
          {editing ? `Edit route — ${editing.name}` : "Create route"}
        </h3>
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          <Field label="Route name">
            <Input value={form.name ?? ""} onChange={(e) => set({ name: e.target.value })} placeholder="Route 4 — Ashok Nagar" />
          </Field>
          <Field label="Route code">
            <Input value={form.route_code ?? ""} onChange={(e) => set({ route_code: e.target.value })} placeholder="RT-04" />
          </Field>
          <Field label="Shift">
            <select
              value={form.shift ?? "BOTH"}
              aria-label="Shift"
              className="rounded-lg px-3 py-2 text-sm"
              style={{ border: "1px solid #e4e7ec" }}
              onChange={(e) => set({ shift: e.target.value as RouteInput["shift"] })}
            >
              <option value="BOTH">Both shifts</option>
              <option value="MORNING">Morning</option>
              <option value="EVENING">Evening</option>
            </select>
          </Field>
          <Field label="Status">
            <select
              value={form.route_status ?? "ACTIVE"}
              aria-label="Route status"
              className="rounded-lg px-3 py-2 text-sm"
              style={{ border: "1px solid #e4e7ec" }}
              onChange={(e) => set({ route_status: e.target.value as RouteInput["route_status"] })}
            >
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended</option>
              <option value="DRAFT">Draft</option>
            </select>
          </Field>
          <Field label="Start point">
            <Input value={form.start_point ?? ""} onChange={(e) => set({ start_point: e.target.value })} placeholder="Depot / first stop" />
          </Field>
          <Field label="End point">
            <Input value={form.end_point ?? ""} onChange={(e) => set({ end_point: e.target.value })} placeholder="Campus" />
          </Field>
          <Field label="Distance (km)">
            <Input
              type="number"
              value={form.total_distance_km ?? ""}
              onChange={(e) => set({ total_distance_km: e.target.value === "" ? null : Number(e.target.value) })}
            />
          </Field>
          <Field label="Est. minutes">
            <Input
              type="number"
              value={form.estimated_minutes ?? ""}
              onChange={(e) => set({ estimated_minutes: e.target.value === "" ? null : Number(e.target.value) })}
            />
          </Field>
          <Field label="Vehicle">
            <select
              value={form.assigned_vehicle_id ?? ""}
              aria-label="Assigned vehicle"
              className="rounded-lg px-3 py-2 text-sm"
              style={{ border: "1px solid #e4e7ec" }}
              onChange={(e) => set({ assigned_vehicle_id: e.target.value ? Number(e.target.value) : null })}
            >
              <option value="">— none —</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.reg_number} · {v.seating_capacity} seats
                </option>
              ))}
            </select>
          </Field>
          <Field label="Primary driver">
            <select
              value={form.primary_driver_id ?? ""}
              aria-label="Primary driver"
              className="rounded-lg px-3 py-2 text-sm"
              style={{ border: "1px solid #e4e7ec" }}
              onChange={(e) => set({ primary_driver_id: e.target.value ? Number(e.target.value) : null })}
            >
              <option value="">— none —</option>
              {drivers.filter((d) => d.staff_role === "DRIVER").map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Attendant">
            <select
              value={form.attendant_id ?? ""}
              aria-label="Attendant"
              className="rounded-lg px-3 py-2 text-sm"
              style={{ border: "1px solid #e4e7ec" }}
              onChange={(e) => set({ attendant_id: e.target.value ? Number(e.target.value) : null })}
            >
              <option value="">— none —</option>
              {drivers.filter((d) => d.staff_role === "ATTENDANT").map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Capacity override">
            <Input
              type="number"
              value={form.capacity ?? ""}
              onChange={(e) => set({ capacity: e.target.value === "" ? undefined : Number(e.target.value) })}
              placeholder="Defaults to the vehicle's seats"
            />
          </Field>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" disabled={pending} onClick={() => void submit()}>
            {pending ? "Saving…" : editing ? "Save changes" : "Create route"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function seed(route: TransportRouteDetail | null): RouteInput {
  return route
    ? {
        name: route.name,
        vehicle_number: route.vehicle_number,
        driver_name: route.driver_name,
        driver_phone: route.driver_phone,
        capacity: route.capacity,
        fee_amount: route.fee_amount,
        route_code: route.route_code,
        shift: route.shift,
        start_point: route.start_point,
        end_point: route.end_point,
        total_distance_km: route.total_distance_km,
        estimated_minutes: route.estimated_minutes,
        assigned_vehicle_id: route.assigned_vehicle_id,
        primary_driver_id: route.primary_driver_id,
        attendant_id: route.attendant_id,
        route_status: route.route_status,
      }
    : { name: "", shift: "BOTH", route_status: "ACTIVE" };
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-xs text-ink-600">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}
