/** /transport/maintenance page composer (T4): Fuel & mileage · Service &
 * repair tickets · Fleet cost summary. */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { transportService, type MaintenanceTicket } from "@/services/transportService";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { usePermission } from "@/auth/rbac/usePermission";
import { Button } from "@/components/ui/button";
import { CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import { FuelKpis } from "./maintenance/FuelKpis";
import { FuelLogModal } from "./maintenance/FuelLogModal";
import { FuelHistory } from "./maintenance/FuelHistory";
import { TicketsTab } from "./maintenance/TicketsTab";
import { TicketCreateModal } from "./maintenance/TicketCreateModal";
import { TicketDrawer } from "./maintenance/TicketDrawer";
import { CostSummary } from "./maintenance/CostSummary";

type SubTab = "fuel" | "tickets" | "costs";

export function MaintenancePage({ iid }: { iid: number }) {
  const qc = useQueryClient();
  const [subTab, setSubTab] = useState<SubTab>("fuel");
  const [fuelModal, setFuelModal] = useState(false);
  const [ticketModal, setTicketModal] = useState(false);
  const [ticket, setTicket] = useState<MaintenanceTicket | null>(null);
  const { can } = usePermission();
  const canManage = can("transport.maintenance.manage");

  const fuel = useQuery({
    queryKey: ["transport", "fuel-all", iid],
    queryFn: () => transportService.fuelLogsAll(iid),
  });
  const vehicles = useQuery({
    queryKey: ["transport", "fleet-vehicles", iid],
    queryFn: () => transportService.vehicles(iid),
  });
  const tickets = useQuery({
    queryKey: ["transport", "tickets", iid],
    queryFn: () => transportService.tickets(iid),
  });
  const costs = useQuery({
    queryKey: ["transport", "fleet-costs", iid],
    queryFn: () => transportService.fleetCosts(iid),
    enabled: subTab === "costs",
  });
  const routes = useQuery({
    queryKey: ["transport", "routes", iid],
    queryFn: () => transportService.routeDetails(iid),
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["transport", "fuel-all", iid] });
    void qc.invalidateQueries({ queryKey: ["transport", "tickets", iid] });
    void qc.invalidateQueries({ queryKey: ["transport", "fleet-vehicles", iid] });
    void qc.invalidateQueries({ queryKey: ["transport", "fleet-costs", iid] });
    void qc.invalidateQueries({ queryKey: ["transport", "trips", iid] });
  };

  if (fuel.isLoading) return <CampusOsLoading label="Loading maintenance" />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Maintenance sections" className="flex gap-1">
          {(
            [
              { id: "fuel", label: "Fuel & mileage" },
              { id: "tickets", label: "Service & repair tickets" },
              { id: "costs", label: "Fleet cost summary" },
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
        {canManage ? (
          <PermissionGate permission="transport.vehicles.manage">
            {subTab === "fuel" ? (
              <Button size="sm" onClick={() => setFuelModal(true)}>
                <Plus size={14} /> Log fuel entry
              </Button>
            ) : null}
            {subTab === "tickets" ? (
              <Button size="sm" onClick={() => setTicketModal(true)}>
                <Plus size={14} /> Create ticket
              </Button>
            ) : null}
          </PermissionGate>
        ) : null}
      </div>

      {subTab === "fuel" ? (
        <div className="space-y-4">
          <FuelKpis logs={fuel.data ?? []} />
          <FuelHistory logs={fuel.data ?? []} />
        </div>
      ) : null}

      {subTab === "tickets" ? (
        <TicketsTab tickets={tickets.data ?? []} loading={tickets.isFetching} onOpen={setTicket} />
      ) : null}

      {subTab === "costs" ? <CostSummary costs={costs.data ?? []} loading={costs.isFetching} /> : null}

      <FuelLogModal
        iid={iid}
        vehicles={vehicles.data ?? []}
        open={fuelModal}
        onClose={() => setFuelModal(false)}
        onLogged={refresh}
      />
      <TicketCreateModal
        iid={iid}
        vehicles={vehicles.data ?? []}
        open={ticketModal}
        onClose={() => setTicketModal(false)}
        onCreated={refresh}
      />
      <TicketDrawer
        iid={iid}
        ticket={ticket}
        routes={routes.data ?? []}
        onClose={() => setTicket(null)}
        onUpdated={refresh}
      />
    </div>
  );
}
