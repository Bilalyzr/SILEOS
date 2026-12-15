/** /transport/allocation page composer (T3): Active riders & passes →
 * Allocate new rider → Transfers & cancellations history. */
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-hot-toast";
import { transportService, type RiderAllocation } from "@/services/transportService";
import { transportApi } from "@/api/campus-transport";
import { usePermission } from "@/auth/rbac/usePermission";
import { accessService } from "@/services/accessService";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import { ActiveRiders } from "./allocation/ActiveRiders";
import { AllocateRider } from "./allocation/AllocateRider";
import { BusPassModal } from "./allocation/BusPassModal";
import { TransferDrawer } from "./allocation/TransferDrawer";

type SubTab = "riders" | "allocate" | "history";

export function AllocationPage({ iid }: { iid: number }) {
  const qc = useQueryClient();
  const [subTab, setSubTab] = useState<SubTab>("riders");
  const [passFor, setPassFor] = useState<RiderAllocation | null>(null);
  const [transferFor, setTransferFor] = useState<RiderAllocation | null>(null);
  const [cancelFor, setCancelFor] = useState<RiderAllocation | null>(null);
  const [busy, setBusy] = useState(false);
  const { can } = usePermission();
  const canManage = can("transport.routes.edit");

  const riders = useQuery({
    queryKey: ["transport", "assignments", iid, "active"],
    queryFn: () => transportService.assignments(iid, "active"),
  });
  const routes = useQuery({
    queryKey: ["transport", "routes", iid],
    queryFn: () => transportService.routeDetails(iid),
  });
  const zones = useQuery({
    queryKey: ["transport", "fee-zones", iid],
    queryFn: () => transportService.feeZones(iid),
  });
  const members = useQuery({
    queryKey: ["access-directory", iid],
    queryFn: () => accessService.directory(iid),
    select: (rows) => rows.map((r) => ({ id: r.member_id ?? r.id, name: r.name })),
  });
  const history = useQuery({
    queryKey: ["transport", "assignments", iid, "closed"],
    queryFn: () => transportService.assignments(iid, "closed"),
    enabled: subTab === "history",
  });

  const riderRows = useMemo(() => riders.data ?? [], [riders.data]);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["transport", "assignments", iid] });
    void qc.invalidateQueries({ queryKey: ["transport", "routes", iid] });
  };

  const cancel = async () => {
    if (!cancelFor) return;
    setBusy(true);
    try {
      await transportApi.end(iid, cancelFor.id);
      toast.success(`Allocation cancelled for ${cancelFor.student_name}`);
      setCancelFor(null);
      refresh();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Could not cancel");
    } finally {
      setBusy(false);
    }
  };

  if (riders.isLoading) return <CampusOsLoading label="Loading riders" />;

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Allocation sections" className="flex gap-1">
        {(
          [
            { id: "riders", label: "Active riders & passes" },
            { id: "allocate", label: "Allocate new rider" },
            { id: "history", label: "Transfers & cancellations" },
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

      {subTab === "riders" ? (
        <ActiveRiders
          riders={riderRows}
          routes={routes.data ?? []}
          loading={riders.isFetching}
          canManage={canManage}
          onViewPass={setPassFor}
          onTransfer={setTransferFor}
          onCancel={setCancelFor}
        />
      ) : null}

      {subTab === "allocate" ? (
        <AllocateRider
          iid={iid}
          riders={riderRows}
          routes={routes.data ?? []}
          members={members.data ?? []}
          feeZones={zones.data ?? []}
          onAllocated={refresh}
        />
      ) : null}

      {subTab === "history" ? (
        <div className="space-y-2">
          <p className="text-sm text-ink-600">
            Transfers carry the seat-count swap and the fee-zone change; cancellations release the seat and end the
            pass. Both are recorded in the campus audit trail.
          </p>
          <ul className="space-y-1 text-sm">
            {(history.data ?? []).slice(0, 20).map((r) => (
              <li key={r.id} className="rounded-lg border px-3 py-2" style={{ borderColor: "#e4e7ec" }}>
                <span className="font-medium text-ink-strong">{r.student_name}</span> · pass{" "}
                <span className="tabular-nums">{r.pass_number}</span>
                <span className="block text-xs text-ink-500">
                  {r.route_name ?? `Route ${r.route_id}`} · {r.status} · {r.ended_on ?? "—"}
                </span>
              </li>
            ))}
            {(history.data ?? []).length === 0 ? (
              <li className="text-ink-500">No transfers or cancellations yet.</li>
            ) : null}
          </ul>
        </div>
      ) : null}

      <BusPassModal rider={passFor} onClose={() => setPassFor(null)} />
      <TransferDrawer
        iid={iid}
        rider={transferFor}
        routes={routes.data ?? []}
        feeZones={zones.data ?? []}
        open={transferFor !== null}
        onClose={() => setTransferFor(null)}
        onTransferred={refresh}
      />
      <ConfirmModal
        open={cancelFor !== null}
        title="Cancel allocation"
        message={`${cancelFor?.student_name}'s bus pass ${cancelFor?.pass_number} will be cancelled and the seat released.`}
        confirmLabel="Cancel allocation"
        danger
        pending={busy}
        onConfirm={() => void cancel()}
        onCancel={() => setCancelFor(null)}
      />
    </div>
  );
}
