/** Route & Stops Timeline Drawer (T2): ordered stops Stop 1 → Campus with
 * pickup/drop times, landmark and fee-zone badge. Add, reorder (↑/↓), edit
 * and remove stops locally; Save pushes the whole ordered list via the
 * route PATCH (the backend replaces stops atomically). */
import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, MapPin, Plus, Trash2, X } from "lucide-react";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { FeeZone, RouteStop, StopInput, TransportRouteDetail } from "@/services/transportService";

interface DraftStop extends StopInput {
  _key: number;
}

export function RouteStopsDrawer({
  route,
  feeZones,
  open,
  onClose,
  onSave,
}: {
  route: TransportRouteDetail | null;
  feeZones: FeeZone[];
  open: boolean;
  onClose: () => void;
  onSave: (routeId: number, stops: StopInput[]) => Promise<void>;
}) {
  const [draft, setDraft] = useState<DraftStop[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [keySeq, setKeySeq] = useState(1);

  // Load the route's stops into the editable draft each time it opens.
  useEffect(() => {
    if (!open || !route) return;
    setDraft(route.stops.map((s: RouteStop) => ({ ...s, _key: s.id })));
    setKeySeq(route.stops.length + 1);
    setDirty(false);
  }, [open, route]);

  const zoneName = (zoneId?: number | null) => feeZones.find((z) => z.id === zoneId)?.name;

  const mutate = (next: DraftStop[]) => {
    setDraft(next);
    setDirty(true);
  };

  const move = (index: number, delta: number) => {
    const next = [...draft];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    mutate(next);
  };

  const save = async () => {
    if (!route) return;
    setSaving(true);
    try {
      await onSave(
        route.id,
        draft.map(({ _key, ...rest }) => rest),
      );
      setDirty(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <DetailDrawer
      open={open}
      title={`Stops timeline — ${route?.name ?? ""}`}
      onClose={onClose}
      footer={
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-ink-500">{dirty ? "Unsaved changes" : `${draft.length} stops`}</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={onClose}>
              <X size={13} /> Close
            </Button>
            <Button size="sm" disabled={!dirty || saving} onClick={() => void save()}>
              {saving ? "Saving…" : "Save order & stops"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-3">
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-ink-700 hover:bg-ink-900/5"
          style={{ border: "1px solid #e4e7ec" }}
          onClick={() => {
            mutate([...draft, { _key: keySeq, name: "", pickup_time: "", drop_time: "", landmark: "" }]);
            setKeySeq((k) => k + 1);
          }}
        >
          <Plus size={13} /> Add stop
        </button>

        {draft.map((stop, i) => (
          <div key={stop._key} className="rounded-xl border p-3" style={{ borderColor: "#e4e7ec", background: "#fff" }}>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-strong">
                <MapPin size={14} className="text-orange-500" />
                {i + 1}. {stop.name || "Unnamed stop"}
              </span>
              <div className="flex items-center gap-1">
                <button type="button" aria-label="Move stop up" onClick={() => move(i, -1)} className="rounded-md p-1.5 text-ink-600 hover:bg-ink-900/5 disabled:opacity-40" disabled={i === 0}>
                  <ArrowUp size={14} />
                </button>
                <button type="button" aria-label="Move stop down" onClick={() => move(i, 1)} className="rounded-md p-1.5 text-ink-600 hover:bg-ink-900/5 disabled:opacity-40" disabled={i === draft.length - 1}>
                  <ArrowDown size={14} />
                </button>
                <button
                  type="button"
                  aria-label="Remove stop"
                  onClick={() => mutate(draft.filter((s) => s._key !== stop._key))}
                  className="rounded-md p-1.5 text-red-600 hover:bg-red-50"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Input
                value={stop.name}
                placeholder="Stop name"
                aria-label="Stop name"
                onChange={(e) => mutate(draft.map((s) => (s._key === stop._key ? { ...s, name: e.target.value } : s)))}
              />
              <Input
                value={stop.landmark ?? ""}
                placeholder="Landmark"
                aria-label="Landmark"
                onChange={(e) => mutate(draft.map((s) => (s._key === stop._key ? { ...s, landmark: e.target.value } : s)))}
              />
              <Input
                value={stop.pickup_time ?? ""}
                placeholder="Pickup HH:MM"
                aria-label="Pickup time"
                onChange={(e) => mutate(draft.map((s) => (s._key === stop._key ? { ...s, pickup_time: e.target.value } : s)))}
              />
              <Input
                value={stop.drop_time ?? ""}
                placeholder="Drop HH:MM"
                aria-label="Drop time"
                onChange={(e) => mutate(draft.map((s) => (s._key === stop._key ? { ...s, drop_time: e.target.value } : s)))}
              />
            </div>
            {zoneName(stop.fee_zone_id) ? (
              <div className="mt-2">
                <StatusBadge status="neutral" label={`Fee zone: ${zoneName(stop.fee_zone_id)}`} />
              </div>
            ) : null}
          </div>
        ))}
        {draft.length === 0 ? <p className="text-sm text-ink-500">No stops yet — add the first pickup point.</p> : null}
      </div>
    </DetailDrawer>
  );
}
