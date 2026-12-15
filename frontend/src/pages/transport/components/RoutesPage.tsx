/** /transport/routes page (T2): Routes table + stops timeline drawer +
 * Create/Edit modal + Fee Zones sub-tab. Data lives in the page; children
 * stay presentational. Mutations are PermissionGate-gated. */
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "react-hot-toast";
import { transportService, type RouteInput, type StopInput, type TransportRouteDetail } from "@/services/transportService";
import { transportApi } from "@/api/campus-transport";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { Button } from "@/components/ui/button";
import { CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import { RoutesTable } from "./routes/RoutesTable";
import { RouteStopsDrawer } from "./routes/RouteStopsDrawer";
import { RouteFormModal } from "./routes/RouteFormModal";
import { FeeZonesTab } from "./routes/FeeZonesTab";

type SubTab = "routes" | "fee-zones";

export function RoutesPage({ iid }: { iid: number }) {
  const qc = useQueryClient();
  const [subTab, setSubTab] = useState<SubTab>("routes");
  const [stopsDrawer, setStopsDrawer] = useState<TransportRouteDetail | null>(null);
  const [form, setForm] = useState<"new" | TransportRouteDetail | null>(null);

  const routes = useQuery({
    queryKey: ["transport", "routes", iid],
    queryFn: () => transportService.routeDetails(iid),
  });
  const fleet = useQuery({
    queryKey: ["transport", "fleet-vehicles", iid],
    queryFn: () => transportService.vehicles(iid),
  });
  const crew = useQuery({
    queryKey: ["transport", "fleet-staff", iid],
    queryFn: () => transportService.staff(iid),
  });
  const zones = useQuery({
    queryKey: ["transport", "fee-zones", iid],
    queryFn: () => transportService.feeZones(iid),
  });

  const routes_ = useMemo(() => routes.data ?? [], [routes.data]);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["transport", "routes", iid] });
  };

  const saveRoute = async (payload: RouteInput, routeId?: number) => {
    if (routeId) {
      await transportApi.updateRoute(iid, routeId, payload as unknown as Record<string, unknown>);
      toast.success("Route updated");
    } else {
      await transportApi.createRoute(iid, payload as never);
      toast.success("Route created — open it to add stops");
    }
    refresh();
  };

  const saveStops = async (routeId: number, stops: StopInput[]) => {
    try {
      await transportApi.updateRoute(iid, routeId, { stops: stops as never });
      toast.success("Stops saved");
      refresh();
      setStopsDrawer(null);
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Could not save stops");
    }
  };

  if (routes.isLoading) return <CampusOsLoading label="Loading routes" />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div role="tablist" aria-label="Routes sections" className="flex gap-1">
          {(
            [
              { id: "routes", label: "Routes & stops" },
              { id: "fee-zones", label: "Fee zones & slabs" },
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
        {subTab === "routes" ? (
          <PermissionGate permission="transport.routes.edit">
            <Button size="sm" onClick={() => setForm("new")}>
              <Plus size={14} /> Create route
            </Button>
          </PermissionGate>
        ) : null}
      </div>

      {subTab === "routes" ? (
        <RoutesTable routes={routes_} loading={routes.isFetching} onOpen={setStopsDrawer} onEdit={setForm} />
      ) : (
        <FeeZonesTab
          zones={zones.data ?? []}
          loading={zones.isLoading}
          onCreate={async (name, monthly) => {
            await transportService.createFeeZone(iid, { name, monthly_fee: monthly });
            void qc.invalidateQueries({ queryKey: ["transport", "fee-zones", iid] });
          }}
          onUpdate={async (zoneId, patch) => {
            await transportService.updateFeeZone(iid, zoneId, patch);
            void qc.invalidateQueries({ queryKey: ["transport", "fee-zones", iid] });
          }}
        />
      )}

      <RouteStopsDrawer
        route={stopsDrawer}
        feeZones={zones.data ?? []}
        open={stopsDrawer !== null}
        onClose={() => setStopsDrawer(null)}
        onSave={saveStops}
      />
      <RouteFormModal
        open={form !== null}
        editing={form === "new" ? null : form}
        vehicles={fleet.data ?? []}
        drivers={crew.data ?? []}
        onClose={() => setForm(null)}
        onSubmit={saveRoute}
      />
    </div>
  );
}
