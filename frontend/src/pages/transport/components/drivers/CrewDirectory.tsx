/** Crew Directory (T2): Drivers | Attendants filter, license expiry alert,
 * police verification, phone, status toggle. Manager edits; finance reads. */
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { COMPLIANCE_TONE, CREW_STATUS_TONE } from "../transport-helpers";
import type { CrewStatus, TransportStaff } from "@/services/transportService";
import { useState } from "react";

export function CrewDirectory({
  staff,
  loading,
  canManage,
  onToggleStatus,
}: {
  staff: TransportStaff[];
  loading: boolean;
  canManage: boolean;
  onToggleStatus: (member: TransportStaff, next: CrewStatus) => Promise<void>;
}) {
  const [crewFilter, setCrewFilter] = useState<"DRIVER" | "ATTENDANT">("DRIVER");
  const [pending, setPending] = useState<{ member: TransportStaff; next: CrewStatus } | null>(null);
  const [busy, setBusy] = useState(false);

  const rows = staff.filter((s) => s.staff_role === crewFilter);

  const apply = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      await onToggleStatus(pending.member, pending.next);
      setPending(null);
    } finally {
      setBusy(false);
    }
  };

  const columns: DataTableColumn<TransportStaff>[] = [
    {
      key: "name",
      header: "Name",
      render: (s) => (
        <span>
          <span className="block font-medium text-ink-strong">{s.name}</span>
          <span className="block text-xs text-ink-500">{s.badge_number || s.emergency_contact || "—"}</span>
        </span>
      ),
    },
    { key: "phone", header: "Phone" },
    {
      key: "license_number",
      header: "Licence",
      render: (s) => (
        <span>
          <span className="block text-sm">{s.license_number || "—"}</span>
          <span className="block text-xs">
            {s.license_expires_at ? `exp ${s.license_expires_at}` : "no expiry on record"}
          </span>
        </span>
      ),
    },
    {
      key: "license_status",
      header: "Licence alert",
      render: (s) => (
        <StatusBadge
          status={COMPLIANCE_TONE[s.license_status] ?? "neutral"}
          label={s.license_status === "UNKNOWN" ? "No date" : s.license_status.replace("_", " ")}
        />
      ),
    },
    {
      key: "police_verified",
      header: "Police check",
      render: (s) =>
        s.police_verified ? (
          <StatusBadge status="approved" label="Verified" />
        ) : (
          <StatusBadge status="pending" label="Pending" />
        ),
    },
    {
      key: "status",
      header: "Status",
      render: (s) => <StatusBadge status={CREW_STATUS_TONE[s.status] ?? "neutral"} label={s.status.replace("_", " ")} />,
    },
    {
      key: "actions",
      header: "",
      render: (s) =>
        canManage ? (
          <button
            type="button"
            className="rounded-md px-2.5 py-1 text-xs font-medium text-ink-700 hover:bg-ink-900/5"
            style={{ border: "1px solid #e4e7ec" }}
            onClick={() =>
              setPending({
                member: s,
                next: s.status === "ACTIVE" ? "ON_LEAVE" : "ACTIVE",
              })
            }
          >
            {s.status === "ACTIVE" ? "Mark on leave" : "Mark active"}
          </button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-3">
      <div role="tablist" aria-label="Crew type" className="flex gap-1">
        {(["DRIVER", "ATTENDANT"] as const).map((role) => (
          <button
            key={role}
            role="tab"
            type="button"
            aria-selected={crewFilter === role}
            onClick={() => setCrewFilter(role)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${crewFilter === role ? "bg-ink-900 text-white" : "text-ink-700 hover:bg-ink-900/5"}`}
          >
            {role === "DRIVER" ? "Drivers" : "Attendants"}
          </button>
        ))}
      </div>
      <DataTable<TransportStaff>
        rows={rows}
        loading={loading}
        rowKey={(s) => s.id}
        searchKeys={["name", "phone", "license_number", "badge_number"]}
        searchPlaceholder="Search name, phone, licence…"
        filters={[
          {
            key: "status", label: "Status",
            options: [
              { label: "Active", value: "ACTIVE" },
              { label: "On leave", value: "ON_LEAVE" },
              { label: "Suspended", value: "SUSPENDED" },
            ],
            predicate: (row, value) => row.status === value,
          },
        ]}
        exportCsv={{ filename: `transport-${crewFilter.toLowerCase()}s` }}
        emptyTitle={crewFilter === "DRIVER" ? "No drivers" : "No attendants"}
        columns={columns}
      />
      <ConfirmModal
        open={pending !== null}
        title="Update crew status"
        message={`${pending?.member.name} will be marked ${pending?.next.replace("_", " ").toLowerCase()}.`}
        confirmLabel="Update status"
        pending={busy}
        onConfirm={() => void apply()}
        onCancel={() => setPending(null)}
      />
    </div>
  );
}
