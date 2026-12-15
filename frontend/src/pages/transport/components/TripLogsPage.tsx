/** /transport/trip-logs page (T3): dispatch board + incident log sub-tab.
 * Control bar: date picker (default today), shift toggle, Generate trips. */
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-hot-toast";
import { todayIso } from "./trip-helpers";
import { transportService, type Severity, type TripLog } from "@/services/transportService";
import { usePermission } from "@/auth/rbac/usePermission";
import { Button } from "@/components/ui/button";
import { Zap } from "lucide-react";
import { CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import { TripBoard } from "./trips/TripBoard";
import { TripActionModal, type TripFormState } from "./trips/TripActionModal";
import { IncidentLog } from "./trips/IncidentLog";

type SubTab = "board" | "incidents";

export function TripLogsPage({ iid }: { iid: number }) {
  const qc = useQueryClient();
  const [subTab, setSubTab] = useState<SubTab>("board");
  const [day, setDay] = useState(todayIso());
  const [shift, setShift] = useState<"MORNING" | "EVENING">("MORNING");
  const [action, setAction] = useState<TripFormState | null>(null);
  const [generating, setGenerating] = useState(false);
  const { can } = usePermission();
  const canManage = can("transport.trips.manage");

  const trips = useQuery({
    queryKey: ["transport", "trips", iid, day],
    queryFn: () => transportService.trips(iid, day),
  });
  const vehicles = useQuery({
    queryKey: ["transport", "fleet-vehicles", iid],
    queryFn: () => transportService.vehicles(iid),
  });
  const staff = useQuery({
    queryKey: ["transport", "fleet-staff", iid],
    queryFn: () => transportService.staff(iid),
  });
  const routes = useQuery({
    queryKey: ["transport", "routes", iid],
    queryFn: () => transportService.routeDetails(iid),
  });
  const incidents = useQuery({
    queryKey: ["transport", "incidents", iid],
    queryFn: () => transportService.incidents(iid, "all"),
    enabled: subTab === "incidents",
  });

  const dayTrips = useMemo(
    () => (trips.data ?? []).filter((t) => t.shift === shift),
    [trips.data, shift],
  );

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["transport", "trips", iid] });
    void qc.invalidateQueries({ queryKey: ["transport", "incidents", iid] });
    void qc.invalidateQueries({ queryKey: ["transport", "fleet-vehicles", iid] });
  };

  const generate = async () => {
    setGenerating(true);
    try {
      const res = await transportService.generateTrips(iid, day, shift);
      toast.success(`${res.created} trips generated${res.skipped ? `, ${res.skipped} skipped` : ""}`);
      refresh();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Could not generate");
    } finally {
      setGenerating(false);
    }
  };

  const applyAction = async (payload: Record<string, unknown>, incident?: { type: string; severity: Severity; description: string }) => {
    if (!action) return;
    const trip = action.trip;
    await transportService.updateTrip(iid, trip.id, payload);
    if (incident) {
      await transportService.createIncident(iid, {
        trip_id: trip.id,
        route_id: trip.route_id,
        vehicle_id: trip.vehicle_id ?? undefined,
        incident_type: incident.type as never,
        severity: incident.severity,
        description: incident.description,
      });
      toast.success("Incident logged — alert surfaced to the dashboard and rider portal");
    } else {
      toast.success("Trip updated");
    }
    refresh();
  };

  if (trips.isLoading) return <CampusOsLoading label="Loading the dispatch board" />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div role="tablist" aria-label="Trip sections" className="flex gap-1">
          {(
            [
              { id: "board", label: "Dispatch board" },
              { id: "incidents", label: "Incident & breakdown log" },
            ] as { id: SubTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={subTab === t.id}
              onClick={() => setSubTab(t.id)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium ${subTab === t.id ? "bg-ink-900 text-white" : "text-ink-700 hover:bg-ink-900/5"}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {subTab === "board" ? (
          <div className="flex flex-wrap items-end gap-2">
            <label className="block text-xs text-ink-600">
              <span className="mb-1 block">Date</span>
              <input
                type="date"
                value={day}
                onChange={(e) => setDay(e.target.value)}
                className="rounded-lg px-3 py-2 text-sm"
                style={{ border: "1px solid #e4e7ec" }}
                aria-label="Trip date"
              />
            </label>
            <div className="flex gap-1" role="group" aria-label="Shift">
              {(
                [
                  { id: "MORNING", label: "Morning pickup" },
                  { id: "EVENING", label: "Evening drop" },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={shift === s.id}
                  onClick={() => setShift(s.id)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium ${shift === s.id ? "bg-ink-900 text-white" : "text-ink-700 hover:bg-ink-900/5"}`}
                >
                  {s.label}
                </button>
              ))}
            </div>
            {canManage ? (
              <Button size="sm" disabled={generating} onClick={() => void generate()}>
                <Zap size={14} /> {generating ? "Generating…" : `Generate ${shift === "MORNING" ? "morning" : "evening"} trips`}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {subTab === "board" ? (
        <TripBoard
          trips={dayTrips}
          vehicles={vehicles.data ?? []}
          staff={staff.data ?? []}
          routes={(routes.data ?? []).map((r) => ({ id: r.id, name: r.name, route_code: r.route_code }))}
          canManage={canManage}
          onStart={(trip: TripLog) => setAction({ mode: "start", trip })}
          onBoarding={(trip: TripLog) => setAction({ mode: "boarding", trip })}
          onComplete={(trip: TripLog) => setAction({ mode: "complete", trip })}
          onDelay={(trip: TripLog) => setAction({ mode: "delay", trip })}
        />
      ) : (
        <IncidentLog incidents={incidents.data ?? []} iid={iid} canManage={canManage} />
      )}

      <TripActionModal state={action} pending={false} onSubmit={applyAction} onClose={() => setAction(null)} />
    </div>
  );
}
