/** /transport/vehicles page (T2): Fleet Registry + Compliance & Expiry Vault.
 * Row click opens the vehicle drawer with specs, route and summaries. */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { transportService, type TransportVehicle } from "@/services/transportService";
import { usePermission } from "@/auth/rbac/usePermission";
import { CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import { FleetRegistry } from "./vehicles/FleetRegistry";
import { VehicleDrawer } from "./vehicles/VehicleDrawer";
import { ComplianceVault } from "./vehicles/ComplianceVault";

type SubTab = "registry" | "compliance";

export function VehiclesPage({ iid }: { iid: number }) {
  const [subTab, setSubTab] = useState<SubTab>("registry");
  const [drawer, setDrawer] = useState<TransportVehicle | null>(null);
  const { can } = usePermission();
  const canManage = can("transport.vehicles.manage");

  const vehicles = useQuery({
    queryKey: ["transport", "fleet-vehicles", iid],
    queryFn: () => transportService.vehicles(iid),
  });
  const routes = useQuery({
    queryKey: ["transport", "routes", iid],
    queryFn: () => transportService.routeDetails(iid),
  });

  if (vehicles.isLoading) return <CampusOsLoading label="Loading fleet" />;

  const routeRefs = (routes.data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    assigned_vehicle_id: r.assigned_vehicle_id,
  }));

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Fleet sections" className="flex gap-1">
        {(
          [
            { id: "registry", label: "Fleet registry" },
            { id: "compliance", label: "Compliance & expiry vault" },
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

      {subTab === "registry" ? (
        <FleetRegistry vehicles={vehicles.data ?? []} routes={routeRefs} loading={vehicles.isFetching} onOpen={setDrawer} />
      ) : (
        <ComplianceVault vehicles={vehicles.data ?? []} iid={iid} canManage={canManage} />
      )}

      <VehicleDrawer vehicle={drawer} routes={routeRefs} iid={iid} onClose={() => setDrawer(null)} />
    </div>
  );
}
