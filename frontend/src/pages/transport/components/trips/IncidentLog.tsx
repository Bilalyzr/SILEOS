/** Incident & Breakdown Log (T3 sub-tab): filterable by type and severity,
 * with resolution notes and a mark-resolved action. */
import { useState } from "react";
import { toast } from "react-hot-toast";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { Input } from "@/components/ui/input";
import { transportService, type TripIncidentRow } from "@/services/transportService";

const SEV_TONE: Record<string, string> = {
  LOW: "neutral",
  MEDIUM: "pending",
  HIGH: "rejected",
  CRITICAL: "suspended",
};

export function IncidentLog({
  incidents,
  iid,
  canManage,
}: {
  incidents: TripIncidentRow[];
  iid: number;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const [resolving, setResolving] = useState<TripIncidentRow | null>(null);
  const [notes, setNotes] = useState("");
  const [pending, setPending] = useState(false);

  const resolve = async () => {
    if (!resolving) return;
    setPending(true);
    try {
      await transportService.resolveIncident(iid, resolving.id, notes);
      toast.success("Incident marked resolved");
      void qc.invalidateQueries({ queryKey: ["transport", "incidents", iid] });
      setResolving(null);
      setNotes("");
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Could not resolve");
    } finally {
      setPending(false);
    }
  };

  const columns: DataTableColumn<TripIncidentRow>[] = [
    {
      key: "route_name",
      header: "Route",
      render: (r) => r.route_name || `Route ${r.route_id}`,
    },
    { key: "incident_type", header: "Type", render: (r) => r.incident_type.replace("_", " ") },
    {
      key: "severity",
      header: "Severity",
      render: (r) => <StatusBadge status={SEV_TONE[r.severity] ?? "neutral"} label={r.severity} />,
    },
    {
      key: "description",
      header: "Description",
      render: (r) => <span className="block max-w-72 truncate text-sm">{r.description || "—"}</span>,
    },
    {
      key: "resolved",
      header: "State",
      render: (r) =>
        r.resolved ? <StatusBadge status="approved" label="Resolved" /> : <StatusBadge status="pending" label="Open" />,
    },
    {
      key: "resolution_notes",
      header: "Resolution",
      render: (r) => <span className="block max-w-60 truncate text-sm">{r.resolution_notes || "—"}</span>,
    },
    {
      key: "actions",
      header: "",
      render: (r) =>
        canManage && !r.resolved ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setResolving(r);
              setNotes("");
            }}
          >
            Resolve
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-3">
      <DataTable<TripIncidentRow>
        rows={incidents}
        rowKey={(r) => r.id}
        searchKeys={["route_name", "description", "incident_type"]}
        searchPlaceholder="Search route, description…"
        filters={[
          {
            key: "incident_type", label: "Type",
            options: ["BREAKDOWN", "TRAFFIC_DELAY", "ACCIDENT", "BEHAVIOR", "ROUTE_DEVIATION"].map((t) => ({
              label: t.replace("_", " "), value: t,
            })),
            predicate: (row, value) => row.incident_type === value,
          },
          {
            key: "severity", label: "Severity",
            options: ["LOW", "MEDIUM", "HIGH", "CRITICAL"].map((s) => ({ label: s, value: s })),
            predicate: (row, value) => row.severity === value,
          },
          {
            key: "state", label: "State",
            options: [
              { label: "Open", value: "open" },
              { label: "Resolved", value: "resolved" },
            ],
            predicate: (row, value) => (value === "open" ? !row.resolved : row.resolved),
          },
        ]}
        exportCsv={{ filename: "transport-incidents" }}
        emptyTitle="No incidents logged"
        emptyDescription="Delays and breakdowns logged from the dispatch board appear here."
        columns={columns}
      />

      <ConfirmModal
        open={resolving !== null}
        title="Mark incident resolved"
        message={
          <span>
            Resolution notes:
            <Input
              className="mt-2"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="What was done?"
              aria-label="Resolution notes"
            />
          </span>
        }
        confirmLabel="Mark resolved"
        pending={pending}
        onConfirm={() => void resolve()}
        onCancel={() => setResolving(null)}
      />
    </div>
  );
}
