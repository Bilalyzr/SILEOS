/** Allocate New Rider (T3 tab 2): rider selector (excludes riders holding an
 * active pass), route selector with live remaining seats, boarding-stop
 * picker (shows pickup/drop + fee zone slab), shift — submit mints the pass. */
import { useMemo, useState } from "react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import type { FeeZone, RiderAllocation, TransportRouteDetail } from "@/services/transportService";
import { transportApi } from "@/api/campus-transport";
import { occupancyPct } from "../transport-helpers";

export function AllocateRider({
  iid,
  riders,
  routes,
  members,
  feeZones,
  onAllocated,
}: {
  iid: number;
  riders: RiderAllocation[];
  routes: TransportRouteDetail[];
  members: { id: number; name: string }[];
  feeZones: FeeZone[];
  onAllocated: () => void;
}) {
  const [memberId, setMemberId] = useState("");
  const [routeId, setRouteId] = useState("");
  const [stopId, setStopId] = useState("");
  const [shift, setShift] = useState("BOTH");
  const [pending, setPending] = useState(false);

  const activeHolderIds = useMemo(() => new Set(riders.map((r) => r.member_id)), [riders]);
  const eligible = members.filter((m) => !activeHolderIds.has(m.id));
  const route = routes.find((r) => String(r.id) === routeId) ?? null;
  const stop = route?.stops.find((s) => String(s.id) === stopId) ?? null;
  const zone = feeZones.find((z) => z.id === stop?.fee_zone_id);
  const remaining = route ? route.capacity - route.occupied : 0;
  const full = route ? remaining <= 0 : false;

  const submit = async () => {
    if (!memberId || !route || !stop) {
      toast.error("Pick the rider, route and boarding stop");
      return;
    }
    if (full) {
      toast.error("That route is full — pick another route or raise capacity");
      return;
    }
    setPending(true);
    try {
      await transportApi.assign(iid, route.id, Number(memberId), Number(stopId), shift);
      toast.success(`Bus pass issued — ${route.route_code || route.name}`);
      setMemberId("");
      setRouteId("");
      setStopId("");
      setShift("BOTH");
      onAllocated();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Could not allocate");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="max-w-xl space-y-4">
      <Select label="Rider (no active pass)" value={memberId} onChange={setMemberId}>
        <option value="">— pick a rider —</option>
        {eligible.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name} (ID {m.id})
          </option>
        ))}
      </Select>

      <Select label="Route" value={routeId} onChange={(v) => { setRouteId(v); setStopId(""); }}>
        <option value="">— pick a route —</option>
        {routes.map((r) => {
          const left = r.capacity - r.occupied;
          return (
            <option key={r.id} value={r.id} disabled={left <= 0}>
              {r.route_code || r.name} · {left} of {r.capacity} seats free {left <= 0 ? "(FULL)" : ""}
            </option>
          );
        })}
      </Select>

      {route ? (
        <div className="rounded-xl border p-3 text-sm" style={{ borderColor: "#e4e7ec" }}>
          <div className="flex items-center justify-between">
            <span className="text-ink-600">Seats</span>
            <span className={`tabular-nums font-medium ${full ? "text-red-600" : "text-ink-strong"}`}>
              {route.occupied} / {route.capacity} · {remaining} free
            </span>
          </div>
          <div className="mt-1.5 h-1.5 rounded-full bg-ink-900/10">
            <div
              className={`h-1.5 rounded-full ${occupancyPct(route.occupied, route.capacity) >= 100 ? "bg-red-500" : "bg-emerald-500"}`}
              style={{ width: `${occupancyPct(route.occupied, route.capacity)}%` }}
            />
          </div>
          {full ? <p className="mt-2 text-xs text-red-600">This route is full — allocation is blocked.</p> : null}
        </div>
      ) : null}

      <Select label="Boarding stop" value={stopId} onChange={setStopId} disabled={!route}>
        <option value="">— pick a stop —</option>
        {(route?.stops ?? []).map((s) => (
          <option key={s.id} value={s.id}>
            {s.sequence}. {s.name}
          </option>
        ))}
      </Select>

      {stop ? (
        <div className="rounded-xl border p-3 text-sm" style={{ borderColor: "#e4e7ec" }}>
          <div className="flex justify-between">
            <span className="text-ink-600">Pickup / drop</span>
            <span className="tabular-nums text-ink-strong">
              {stop.pickup_time || "—"} / {stop.drop_time || "—"}
            </span>
          </div>
          <div className="mt-1 flex justify-between">
            <span className="text-ink-600">Fee zone slab</span>
            <span className="text-ink-strong">
              {zone ? `${zone.name} · ₹${zone.monthly_fee.toLocaleString("en-IN")}/mo` : stop.monthly_fee ? `₹${stop.monthly_fee}/mo` : "—"}
            </span>
          </div>
        </div>
      ) : null}

      <Select label="Shift" value={shift} onChange={setShift}>
        <option value="BOTH">Both shifts</option>
        <option value="MORNING">Morning</option>
        <option value="EVENING">Evening</option>
      </Select>

      <Button size="sm" disabled={pending || full} onClick={() => void submit()}>
        {pending ? "Allocating…" : "Allocate & issue bus pass"}
      </Button>
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  children,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <label className="block text-xs text-ink-600">
      <span className="mb-1 block">{label}</span>
      <select
        value={value}
        disabled={disabled}
        aria-label={label}
        className="w-full rounded-lg px-3 py-2 text-sm"
        style={{ border: "1px solid #e4e7ec" }}
        onChange={(e) => onChange(e.target.value)}
      >
        {children}
      </select>
    </label>
  );
}
