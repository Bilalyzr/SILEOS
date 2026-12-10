/**
 * The per-role Campus dashboards (Phase 2). One parameterized page, five
 * exported wrappers — Finance / Hostel / Transport workspaces, the Teacher
 * Portal and the Student Portal. Each renders inside the role-adaptive shell
 * (CampusWorkspaceShell), shows the role's Today action centre and
 * permission-gated quick links into its workspace sections.
 */
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { institutionApi } from "@/api/institutions";
import type { CampusOsRole } from "@/api/campus-os";
import { CampusActionCenter } from "@/components/institutions/CampusActionCenter";
import { CampusWorkspaceShell } from "@/components/layout/CampusWorkspaceShell";
import { WorkspacePageLayout } from "@/components/shared/WorkspacePageLayout";
import { AccessDenied } from "@/auth/rbac/AccessDenied";
import { usePermission } from "@/auth/rbac/usePermission";
import { hasPermission, type PermissionKey } from "@/config/permissions";
import { WORKSPACE_BRANCHES } from "@/config/navigation";
import { DashboardAnalytics } from "@/components/analytics/DashboardAnalytics";
import type { CampusRoleKey } from "@/config/roles";
import { InfinityTrace } from "@/components/loading/InfinityTrace";

type DashKey = "finance" | "hostel" | "transport" | "teacher" | "student";

interface DashConfig {
  /** Role handed to CampusActionCenter for the per-role Today view. */
  osRole: CampusOsRole;
  /** The permission this dashboard requires (and the account holds). */
  permission: PermissionKey;
  title: string;
  subtitle: string;
  branch: string;
}

const CONFIG: Record<DashKey, DashConfig> = {
  finance: {
    osRole: "finance",
    permission: "finance.fees.view",
    title: "Finance workspace",
    subtitle: "Fee plans, assignments, cash desk, reminders and collection reports.",
    branch: "finance",
  },
  hostel: {
    osRole: "warden",
    permission: "hostel.blocks.view",
    title: "Hostel workspace",
    subtitle: "Blocks, rooms and allocations, out-passes and the visitor register.",
    branch: "hostel",
  },
  transport: {
    osRole: "transport",
    permission: "transport.routes.view",
    title: "Transport workspace",
    subtitle: "Routes, stops, student assignments and daily boarding.",
    branch: "transport",
  },
  teacher: {
    osRole: "teacher",
    permission: "courses.courses.view",
    title: "Teacher portal",
    subtitle: "Your teaching day: batches, attendance, grading and your leave.",
    branch: "staff",
  },
  student: {
    osRole: "student",
    permission: "academics.timetable.view",
    title: "Student portal",
    subtitle: "Your academics, results, fees, hostel and transport in one place.",
    branch: "batches",
  },
};

const ROLE_TO_DASH: Record<string, DashKey> = {
  finance: "finance",
  hostel: "hostel",
  manager: "transport", // the Manager account runs the Transport workspace
  camp_teacher: "teacher",
  camp_student: "student",
};

export function CampusRoleDashboard({ dash }: { dash: DashKey }) {
  const cfg = CONFIG[dash];
  const { role } = usePermission();
  const navigate = useNavigate();

  // Resolve the account's institution (first active membership).
  const list = useQuery({ queryKey: ["institutions"], queryFn: institutionApi.list });
  const iid = list.data?.[0]?.id;

  const overview = useQuery({
    queryKey: ["institution-overview", iid],
    queryFn: () => institutionApi.overview(iid as number),
    enabled: !!iid,
  });

  if (list.isLoading) {
    return <InfinityTrace label="Opening your campus" fullscreen />;
  }
  if (!iid) {
    return (
      <AccessDenied
        message="This account is not a member of a campus yet. Ask your Campus admin to create your ID."
      />
    );
  }
  // Strict: the dashboard's own permission, plus the role must map to it.
  if (ROLE_TO_DASH[role] !== dash && role !== "superadmin" && role !== "admin") {
    return <AccessDenied permission={cfg.permission} />;
  }
  if (!hasPermission(role as CampusRoleKey, cfg.permission)) {
    return <AccessDenied permission={cfg.permission} />;
  }

  const branch = WORKSPACE_BRANCHES.find((b) => b.key === cfg.branch);
  const quickLinks = (branch?.items ?? []).filter((item) =>
    hasPermission(role as CampusRoleKey, item.permission),
  );

  return (
    <CampusWorkspaceShell
      role={role}
      institutionId={iid}
      institutionName={overview.data?.institution.name ?? "Campus"}
    >
      <WorkspacePageLayout
        title={cfg.title}
        subtitle={cfg.subtitle}
        actions={
          quickLinks.length > 0 && dash !== "student" && dash !== "teacher" ? (
            quickLinks.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  navigate(item.route.replace(":institutionId", String(iid)))
                }
                className="rounded-pill border border-ink-900/15 bg-limestone-50 px-4 py-2 text-sm font-medium text-ink-900 transition-colors hover:bg-limestone-100"
              >
                {item.label}
              </button>
            ))
          ) : (
            <Link
              to={`/institutions/${iid}/overview`}
              className="rounded-pill border border-ink-900/15 bg-limestone-50 px-4 py-2 text-sm font-medium text-ink-900 transition-colors hover:bg-limestone-100"
            >
              Open my campus
            </Link>
          )
        }
      >
        {overview.isLoading || !overview.data ? (
          <InfinityTrace label="Loading your workspace" />
        ) : (
          <>
            <section className="campus-panel rounded-xl border border-ink-900/10 bg-white p-4">
              <CampusActionCenter data={overview.data} role={cfg.osRole} />
            </section>
            <DashboardAnalytics institutionId={iid} role={cfg.osRole} title={cfg.title} />
            {quickLinks.length > 0 ? (
              <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {quickLinks.map((item) => (
                  <Link
                    key={item.key}
                    to={item.route.replace(":institutionId", String(iid))}
                    className="rounded-xl border border-ink-900/10 bg-limestone-50 px-4 py-3 text-sm font-medium text-ink-900 transition-colors hover:border-ink-900/30"
                  >
                    {item.label}
                    <span className="block text-xs font-normal text-ink-500">Open in workspace</span>
                  </Link>
                ))}
              </section>
            ) : null}
          </>
        )}
      </WorkspacePageLayout>
    </CampusWorkspaceShell>
  );
}

export const FinanceDashboard = () => <CampusRoleDashboard dash="finance" />;
export const HostelDashboard = () => <CampusRoleDashboard dash="hostel" />;
export const TransportDashboard = () => <CampusRoleDashboard dash="transport" />;
export const TeacherPortal = () => <CampusRoleDashboard dash="teacher" />;
export const StudentPortal = () => <CampusRoleDashboard dash="student" />;
