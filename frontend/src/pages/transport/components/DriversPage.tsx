/** /transport/drivers page (T2): crew directory + shift roster & substitutes. */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-hot-toast";
import { transportService, type CrewStatus, type TransportStaff } from "@/services/transportService";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { usePermission } from "@/auth/rbac/usePermission";
import { CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import { CrewDirectory } from "./drivers/CrewDirectory";
import { ShiftRoster } from "./drivers/ShiftRoster";

type SubTab = "crew" | "roster";

export function DriversPage({ iid }: { iid: number }) {
  const qc = useQueryClient();
  const [subTab, setSubTab] = useState<SubTab>("crew");
  const { can } = usePermission();
  const canManage = can("transport.drivers.manage");

  const staff = useQuery({
    queryKey: ["transport", "fleet-staff", iid],
    queryFn: () => transportService.staff(iid),
  });
  const trips = useQuery({
    queryKey: ["transport", "trips", iid],
    queryFn: () => transportService.trips(iid),
  });
  const routes = useQuery({
    queryKey: ["transport", "routes", iid],
    queryFn: () => transportService.routeDetails(iid),
  });

  const toggleStatus = async (member: TransportStaff, next: CrewStatus) => {
    try {
      await transportService.updateStaff(iid, member.id, { status: next });
      toast.success(`${member.name} marked ${next.replace("_", " ").toLowerCase()}`);
      void qc.invalidateQueries({ queryKey: ["transport", "fleet-staff", iid] });
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Could not update");
    }
  };

  if (staff.isLoading) return <CampusOsLoading label="Loading crew" />;

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Crew sections" className="flex gap-1">
        {(
          [
            { id: "crew", label: "Crew directory" },
            { id: "roster", label: "Shift roster & substitutes" },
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

      {subTab === "crew" ? (
        <CrewDirectory
          staff={staff.data ?? []}
          loading={staff.isFetching}
          canManage={canManage}
          onToggleStatus={toggleStatus}
        />
      ) : (
        <PermissionGate
          permission="transport.drivers.manage"
          fallback={<p className="text-sm text-ink-500">The roster board is available to transport management.</p>}
        >
          <ShiftRoster
            trips={trips.data ?? []}
            staff={staff.data ?? []}
            routes={(routes.data ?? []).map((r) => ({ id: r.id, name: r.name, primary_driver_id: r.primary_driver_id }))}
            iid={iid}
            canManage={canManage}
          />
        </PermissionGate>
      )}
    </div>
  );
}
