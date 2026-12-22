/**
 * Campus OS People & Access workspace (STEP 3 stable base) — searchable
 * directory of campus accounts with confirm-gated suspend/restore via the
 * audited members endpoint. Tabbed expansion (roles matrix, invitations,
 * audit trail) follows once this base is verified in production.
 */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { Ban, ChevronRight, Eye } from "lucide-react";
import { accessService } from "@/services/accessService";
import { campusImpersonationService } from "@/services/impersonationService";
import { useAuthStore } from "@/store/auth";
import { usePermission, CAMPUS_LANDING_ROUTE } from "@/auth/rbac/usePermission";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { ExportCsvButton } from "@/components/shared/ExportCsvButton";
import { normalizeCampusRole } from "@/config/roles";

interface MemberRow {
  member_id: number;
  /** The account id. Sessions are opened on this, NOT on member_id (the membership row id). */
  user_id?: number;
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

const roleOptions = Object.keys(ROLE_LABELS);

/** Avatar initials from a member name. */
function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function PeopleAccessDirectory({ institutionId }: { institutionId: number }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { role: actorRole } = usePermission();
  const startCampusImpersonation = useAuthStore((s) => s.startCampusImpersonation);
  const [query, setQuery] = React.useState("");
  const [roleFilter, setRoleFilter] = React.useState("all");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [drawer, setDrawer] = React.useState<MemberRow | null>(null);
  const [confirm, setConfirm] = React.useState<PendingConfirm | null>(null);
  const [pending, setPending] = React.useState(false);
  const [viewAs, setViewAs] = React.useState<MemberRow | null>(null);
  const [viewAsPending, setViewAsPending] = React.useState(false);

  /** Answers doc: superadmin/admin may open sessions; admin-tier rows
   *  (owner/admin) are never impersonatable — the backend enforces the same. */
  const canImpersonate = actorRole === "superadmin" || actorRole === "admin";
  const isAdminTier = (m: MemberRow) => m.role === "owner" || m.role === "admin";

  const openSession = async () => {
    if (!viewAs) return;
    setViewAsPending(true);
    try {
      const res = await campusImpersonationService.start(viewAs.user_id ?? viewAs.member_id);
      startCampusImpersonation(
        {
          id: res.target.id,
          display_name: res.target.display_name,
          role: res.target.role,
          email: res.target.email,
        },
        res.access_token,
      );
      setViewAs(null);
      toast.success(`Viewing Campus OS as ${res.target.display_name}`);
      navigate(CAMPUS_LANDING_ROUTE[normalizeCampusRole(res.target.role)] ?? "/institutions");
    } catch (e: unknown) {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
        "Could not open the session";
      toast.error(detail);
    } finally {
      setViewAsPending(false);
    }
  };

  const directory = useQuery({
    queryKey: ["access-directory", institutionId],
    queryFn: () => accessService.directory(institutionId),
  });
  const rows: MemberRow[] = (directory.data ?? []).map((m) => ({
    member_id: Number(m.member_id ?? m.id),
    user_id: m.user_id,
    name: m.name,
    email: m.email,
    role: m.role,
    status: String(m.status ?? "active"),
    department: m.department,
  }));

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
          {canImpersonate && !isAdminTier(m) ? (
            <button
              type="button"
              onClick={() => setViewAs(m)}
              aria-label={`View Campus OS as ${m.name}`}
              title="View as this account (30-min session)"
              className="rounded-lg p-2 text-ink-700 transition-colors hover:bg-ink-900/5"
            >
              <Eye size={15} />
            </button>
          ) : null}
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
          <ExportCsvButton
            filename={`people-access-${institutionId}`}
            headers={["Name", "Email", "Role", "Department", "Status"]}
            rows={filtered.map((m) => [m.name, m.email, ROLE_LABELS[m.role] ?? m.role, m.department ?? "", m.status])}
            label={`Export CSV (${filtered.length})`}
          />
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

      <ConfirmModal
        open={!!viewAs}
        title="View as this account"
        message={
          viewAs
            ? `You will open a 30-minute Campus OS session as ${viewAs.name} (${ROLE_LABELS[viewAs.role] ?? viewAs.role}). Your own session is stashed and restored when you exit. The session is recorded in the platform impersonation log.`
            : ""
        }
        confirmLabel="Open session"
        pending={viewAsPending}
        onConfirm={() => void openSession()}
        onCancel={() => setViewAs(null)}
      />
    </div>
  );
}
