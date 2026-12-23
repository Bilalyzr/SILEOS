/**
 * Shared plumbing for the Phase 3 dedicated workspace pages: institution
 * resolution, the role shell and a typed page factory for sub-pages whose
 * backend is still pending (TODO(api) adapters).
 */
import { usePermissionsVersion } from "@/auth/rbac/usePermission";
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { InfinityTrace } from "@/components/loading/InfinityTrace";
import { CampusWorkspaceShell } from "@/components/layout/CampusWorkspaceShell";
import { AccessDenied } from "@/auth/rbac/AccessDenied";
import { usePermission } from "@/auth/rbac/usePermission";
import { institutionApi } from "@/api/institutions";
import { hasPermission, type PermissionKey } from "@/config/permissions";
import { WorkspacePageLayout } from "@/components/shared/WorkspacePageLayout";
import type { CampusRoleKey } from "@/config/roles";

export interface WorkspaceContext {
  institutionId: number;
  institutionName: string;
}

export function useWorkspace(): {
  ws: WorkspaceContext | null;
  loading: boolean;
} {
  const list = useQuery({ queryKey: ["institutions"], queryFn: institutionApi.list });
  const iid = list.data?.[0]?.id;
  const overview = useQuery({
    queryKey: ["institution-overview", iid],
    queryFn: () => institutionApi.overview(iid as number),
    enabled: !!iid,
  });
  if (list.isLoading) return { ws: null, loading: true };
  if (!iid) return { ws: null, loading: false };
  return {
    ws: { institutionId: iid, institutionName: overview.data?.institution.name ?? "Campus" },
    loading: overview.isLoading,
  };
}

/** Shell + permission frame for one workspace page. */
export function WorkspaceFrame({
  role,
  ws,
  loading,
  permission,
  title,
  subtitle,
  actions,
  children,
}: {
  role: CampusRoleKey;
  ws: WorkspaceContext | null;
  loading: boolean;
  permission: PermissionKey;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { can } = usePermission();
  if (loading || !ws) return <InfinityTrace label={`Opening ${title}`} fullscreen />;
  if (!hasPermission(role, permission)) {
    return <AccessDenied permission={permission} />;
  }
  void can;
  return (
    <CampusWorkspaceShell role={role} institutionId={ws.institutionId} institutionName={ws.institutionName}>
      <div className="px-5 py-5">
        <WorkspacePageLayout title={title} subtitle={subtitle} actions={actions}>
          {children}
        </WorkspacePageLayout>
      </div>
    </CampusWorkspaceShell>
  );
}

/**
 * Page body for sub-pages whose backend is pending (TODO(api) adapters): the
 * typed adapter returns empty rows today and the UI says exactly that.
 */
export function PendingBackendNotice({ apiMarker }: { apiMarker: string }) {
  return (
    <p className="rounded-lg border border-dashed border-ink-900/20 bg-limestone-100 px-4 py-3 text-xs text-ink-600">
      Awaiting backend endpoint — adapter marked{" "}
      <code className="font-mono">{apiMarker}</code> in api/campus-workspaces.ts.
    </p>
  );
}


/**
 * Module dashboard frame (Phase: dashboard rebuild) — the shell + sashaTheme
 * page frame used by every module /dashboard page. Chart/KPI bands are
 * composed by the page itself using DashboardCanvas bands.
 */
export function ModuleDashboardFrame({
  role,
  ws,
  loading,
  permission,
  title,
  subtitle,
  children,
}: {
  role: CampusRoleKey;
  ws: WorkspaceContext | null;
  loading: boolean;
  permission: PermissionKey;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  usePermissionsVersion();
  if (loading || !ws) return <InfinityTrace label={`Opening ${title}`} fullscreen />;
  if (!hasPermission(role, permission)) {
    return <AccessDenied permission={permission} />;
  }
  return (
    <CampusWorkspaceShell role={role} institutionId={ws.institutionId} institutionName={ws.institutionName}>
      <div className="px-5 py-5">
        <WorkspacePageLayout title={title} subtitle={subtitle}>
          {children}
        </WorkspacePageLayout>
      </div>
    </CampusWorkspaceShell>
  );
}