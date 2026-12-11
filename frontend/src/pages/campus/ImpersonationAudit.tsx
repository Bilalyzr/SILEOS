/**
 * ImpersonationAudit — platform-level "who opened a session as whom" feed
 * (Answers 2026-12-11: audit page with open/stale filters + CSV export;
 * camp_superadmin only; never shown inside a campus's own audit trail).
 * Stale sessions (their 30-minute token expired) are closed server-side on
 * read, so "open" always means a session that could still be live.
 */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { CampusWorkspaceShell } from "@/components/layout/CampusWorkspaceShell";
import { AccessDenied } from "@/auth/rbac/AccessDenied";
import { usePermission } from "@/auth/rbac/usePermission";
import { institutionApi } from "@/api/institutions";
import { campusImpersonationService, type ImpersonationAuditRow } from "@/services/impersonationService";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { InfinityTrace } from "@/components/loading/InfinityTrace";

const STATUS_TONE: Record<string, string> = {
  open: "pending",
  stale: "suspended",
  closed: "done",
};

export function ImpersonationAudit() {
  const { role } = usePermission();
  const [status, setStatus] = React.useState<"all" | "open" | "stale" | "closed">("all");

  const list = useQuery({ queryKey: ["institutions"], queryFn: institutionApi.list });
  const iid = list.data?.[0]?.id;

  const logs = useQuery({
    queryKey: ["impersonation-audit", status],
    queryFn: () => campusImpersonationService.auditLogs(status),
  });
  const rows = logs.data ?? [];

  if (list.isLoading) return <InfinityTrace label="Opening your campus" fullscreen />;
  if (!iid) return <AccessDenied message="This account is not a member of a campus yet." />;
  if (role !== "superadmin") {
    return <AccessDenied permission="administration.impersonation.view" />;
  }

  const columns: DataTableColumn<ImpersonationAuditRow>[] = [
    {
      key: "admin_email",
      header: "Opened by",
      render: (r) => (
        <span>
          <span className="block font-medium text-ink-strong">{r.admin_name || r.admin_email}</span>
          <span className="block text-xs text-ink-500">{r.admin_email}</span>
        </span>
      ),
    },
    {
      key: "target_email",
      header: "Session as",
      render: (r) => (
        <span>
          <span className="block font-medium text-ink-strong">{r.target_name || r.target_email}</span>
          <span className="block text-xs text-ink-500">{r.target_email}</span>
        </span>
      ),
    },
    { key: "target_role", header: "Target role" },
    { key: "target_campus", header: "Campus" },
    { key: "actor_role", header: "Actor tier" },
    {
      key: "started_at", header: "Started",
      render: (r) => new Date(r.started_at).toLocaleString(),
    },
    {
      key: "duration_min", header: "Duration",
      render: (r) => (r.duration_min != null ? `${r.duration_min} min` : "—"),
    },
    {
      key: "status", header: "Status",
      render: (r) => <StatusBadge status={STATUS_TONE[r.status] ?? "neutral"} label={r.status} />,
    },
  ];

  return (
    <CampusWorkspaceShell role={role} institutionId={iid} institutionName={list.data?.[0]?.name ?? "Campus"}>
      <div className="space-y-4 px-5 py-5">
        <div>
          <h1 className="text-lg font-semibold text-ink-strong">Impersonation audit</h1>
          <p className="text-sm text-ink-500">
            Platform-level log of "view as" sessions across campuses. Stale sessions are closed
            automatically when their 30-minute token expires.
          </p>
        </div>
        <DataTable<ImpersonationAuditRow>
          rows={rows}
          loading={logs.isLoading}
          rowKey={(r) => r.id}
          searchKeys={["admin_email", "target_email", "target_campus"]}
          searchPlaceholder="Search admin, target or campus…"
          filters={[
            {
              key: "actor_role", label: "Actor",
              options: [
                { label: "Campus superadmin", value: "camp_superadmin" },
                { label: "Campus admin", value: "camp_admin" },
              ],
              predicate: (row, value) => row.actor_role === value,
            },
          ]}
          exportCsv={{ filename: `impersonation-audit-${status}` }}
          toolbarExtra={
            <label className="text-xs text-ink-600">
              <span className="sr-only">Filter by session status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as typeof status)}
                aria-label="Filter by session status"
                className="rounded-pill border border-ink-900/15 bg-limestone-50 px-3 py-2 text-sm text-ink-900 focus:outline-none"
              >
                <option value="all">Session: all</option>
                <option value="open">Open (live)</option>
                <option value="stale">Stale (expired)</option>
                <option value="closed">Closed (exited)</option>
              </select>
            </label>
          }
          emptyTitle="No impersonation sessions"
          emptyDescription="Sessions opened by the Campus superadmin or admins will appear here."
          columns={columns}
        />
      </div>
    </CampusWorkspaceShell>
  );
}
