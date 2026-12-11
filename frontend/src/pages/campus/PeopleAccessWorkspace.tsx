/**
 * Campus OS People & Access workspace (STEP 3 stable base) — searchable
 * directory of campus accounts with confirm-gated suspend/restore via the
 * audited members endpoint. Tabbed expansion (roles matrix, invitations,
 * audit trail) follows once this base is verified in production.
 */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, ChevronRight } from "lucide-react";
import { accessService } from "@/services/accessService";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { ConfirmModal } from "@/components/shared/ConfirmModal";

interface MemberRow {
  member_id: number;
  name: string;
  email: string;
  role: string;
  status: string;
  department?: string;
}

interface PendingConfirm {
  member: MemberRow;
  next: "active" | "suspended";
}

const ROLE_LABELS: Record<string, string> = {
  owner: "Owner",
  admin: "Camp-Admin",
  manager: "Manager",
  finance: "Finance",
  warden: "Warden",
  teacher: "Teacher",
  parent: "Parent",
  student: "Student",
};

export function PeopleAccessDirectory({ institutionId }: { institutionId: number }) {
  const qc = useQueryClient();
  const [query, setQuery] = React.useState("");
  const [roleFilter, setRoleFilter] = React.useState("all");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [drawer, setDrawer] = React.useState<MemberRow | null>(null);
  const [confirm, setConfirm] = React.useState<PendingConfirm | null>(null);
  const [pending, setPending] = React.useState(false);

  const directory = useQuery({
    queryKey: ["access-directory", institutionId],
    queryFn: () => accessService.directory(institutionId),
  });
  const rows = directory.data ?? [];

  const filtered = rows.filter((m) => {
    if (roleFilter !== "all" && m.role !== roleFilter) return false;
    if (statusFilter !== "all" && m.status !== statusFilter) return false;
    if (query && !`${m.name} ${m.email}`.toLowerCase().includes(query.toLowerCase())) return false;
    return true;
  });

  const applyStatus = async () => {
    if (!confirm) return;
    setPending(true);
    try {
      await accessService.setMemberStatus(
        institutionId,
        confirm.member.member_id,
        confirm.next,
        confirm.member.role,
        "",
      );
      setConfirm(null);
      void qc.invalidateQueries({ queryKey: ["access-directory", institutionId] });
    } finally {
      setPending(false);
    }
  };

  const columns: DataTableColumn<MemberRow>[] = [
    {
      key: "name",
      header: "Member",
      render: (m) => (
        <div className="flex items-center gap-3">
          <span
            className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold text-white"
            style={{ background: "linear-gradient(135deg, #f97316, #20345b)" }}
          >
            {initials(m.name)}
          </span>
          <span>
            <span className="block font-medium text-ink-strong">{m.name}</span>
            <span className="block text-xs text-ink-500">{m.email}</span>
          </span>
        </div>
      ),
    },
    {
      key: "role",
      header: "Workspace role",
      render: (m) => (
        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium capitalize ${ROLE_LABELS[m.role] ? "bg-orange-100 text-orange-800" : "bg-neutral-100 text-neutral-600"}`}>
          {ROLE_LABELS[m.role] ?? m.role}
        </span>
      ),
    },
    { key: "department", header: "Department" },
    { key: "status", header: "Status", render: (m) => <StatusBadge status={m.status} /> },
    {
      key: "actions",
      header: "",
      render: (m) => (
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => setConfirm({ member: m, next: m.status === "active" ? "suspended" : "active" })}
            aria-label={m.status === "active" ? "Suspend access" : "Restore access"}
            className={`rounded-lg p-2 transition-colors ${
              m.status === "active" ? "text-red-600 hover:bg-red-50" : "text-green-600 hover:bg-green-50"
            }`}
          >
            <Ban size={15} />
          </button>
          <button
            type="button"
            onClick={() => setDrawer(m)}
            className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium text-ink-700 transition-colors hover:bg-ink-900/5"
            style={{ borderColor: "#e4e7ec" }}
          >
            Manage Access <ChevronRight size={12} />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-xl border p-4" style={{ borderColor: "#e4e7ec", background: "#fff" }}>
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <label className="relative block max-w-md flex-1">
            <span className="sr-only">Search members</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name or email…"
              className="w-full rounded-lg px-3 py-2 text-sm text-ink-strong"
              style={{ border: "1px solid #e4e7ec" }}
            />
          </label>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            aria-label="Filter by role"
            className="rounded-lg px-3 py-2 text-sm"
            style={{ border: "1px solid #e4e7ec" }}
          >
            <option value="all">All roles</option>
            {roleOptions.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r] ?? r}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="rounded-lg px-3 py-2 text-sm"
            style={{ border: "1px solid #e4e7ec" }}
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>
        <div className="mt-3">
          <DataTable<MemberRow>
            rows={filtered}
            loading={directory.isLoading}
            rowKey={(m) => m.member_id}
            searchKeys={[]}
            searchPlaceholder="Search…"
            emptyTitle="No members match"
            columns={columns}
            onRowClick={(m) => setDrawer(m)}
          />
        </div>
      </div>

      <DetailDrawer
        open={!!drawer}
        title={`Manage access — ${drawer?.name ?? ""}`}
        onClose={() => setDrawer(null)}
      >
        {drawer ? (
          <div className="space-y-4">
            <div>
              <p className="text-xs uppercase tracking-wider text-ink-400">Workspace role</p>
              <p className="font-semibold capitalize text-ink-strong">{drawer.role}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-ink-400">Department</p>
              <p className="text-sm text-ink-700">{drawer.department || "—"}</p>
            </div>
            <p className="text-xs text-ink-500">
              Suspend/restore is available from the directory row actions and is recorded in the
              audit trail.
            </p>
          </div>
        ) : null}
      </DetailDrawer>

      <ConfirmModal
        open={!!confirm}
        title={confirm?.next === "suspended" ? "Suspend access" : "Restore access"}
        message={`Access for ${confirm?.member.name ?? ""} will be ${
          confirm?.next === "suspended" ? "suspended" : "restored"
        }. This is recorded in the audit trail.`}
        confirmLabel={confirm?.next === "suspended" ? "Suspend access" : "Restore access"}
        danger={confirm?.next === "suspended"}
        pending={pending}
        onConfirm={() => void applyStatus()}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
