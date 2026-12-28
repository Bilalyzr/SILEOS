/**
 * CampusWorkspaceShell: the role-adaptive workspace chrome.
 *
 * Builds the sidebar from the Phase 1 navigation config, per role:
 * - finance / hostel / manager: ONLY their workspace pages
 * - camp_teacher / camp_student: their clean portal branches
 * - superadmin / admin: the executive dashboard on top, then collapsible
 *   workspace groups; Plan & Usage / Trust / Audit logs are Superadmin-only
 *   (the admin role does not hold those permission keys).
 *
 * Also renders Workspace > Page breadcrumbs and the dev-only 7-role preview
 * switcher (stripped from production builds). Preview swaps the rendered role
 * client-side — it never touches the session.
 */
import { usePermissionsVersion } from "@/auth/rbac/usePermission";
import * as React from "react";
import { useLocation } from "react-router-dom";
import { BookOpen, GraduationCap, LayoutDashboard, MessageCircle, Settings, ShieldCheck } from "lucide-react";
import type { SidebarItem } from "@/components/dashboard/DashboardSidebar";
import { DashboardWorkspace } from "@/components/dashboard/DashboardWorkspace";
import { BedDouble, Bus, Wallet, type LucideIcon } from "lucide-react";
import { adminSidebar, superadminSidebar } from "./admin-sidebar";
import { SeatWarning } from "./SeatWarning";
import { CampusImpersonationBanner } from "@/components/campus/CampusImpersonationBanner";
import { isImpersonating } from "@/store/auth";
import { hasPermission, type PermissionKey } from "@/config/permissions";
import {
  TEACHER_PORTAL_BRANCH,
  STUDENT_PORTAL_BRANCH,
  WORKSPACE_BRANCHES,
} from "@/config/navigation";
import { CAMPUS_ROLE_LABELS, type CampusRoleKey } from "@/config/roles";

const WalletIcon: LucideIcon = Wallet;
const HostelIcon: LucideIcon = BedDouble;
const TransportIcon: LucideIcon = Bus;

const BRANCH_OF_ROLE: Partial<Record<CampusRoleKey, string>> = {
  finance: "finance",
  hostel: "hostel",
  manager: "transport",
};

/** Generic icon per workspace branch (branch-specific where it matters). */
function branchIcon(key: string): LucideIcon {
  const map: Record<string, LucideIcon> = {
    finance: WalletIcon,
    hostel: HostelIcon,
    transport: TransportIcon,
  };
  return map[key] ?? LayoutDashboard;
}

/** Sidebar items for a role, filtered by the permission matrix. */
export function itemsForRole(
  role: CampusRoleKey,
  institutionId: number,
  can: (p: PermissionKey) => boolean,
): SidebarItem[] {
  const branchGroup = (branchKey: string): SidebarItem[] => {
    const branch = WORKSPACE_BRANCHES.find((b) => b.key === branchKey);
    if (!branch) return [];
    const children = branch.items
      .filter((item) => can(item.permission))
      .map((item) => ({
        to: item.route.replace(":institutionId", String(institutionId)),
        label: item.label,
        icon: branchIcon(branch.key),
      }));
    if (children.length === 0) return [];
    return [{ kind: "group" as const, label: branch.label, icon: branchIcon(branch.key), children }];
  };

  if (role === "camp_teacher") {
    return [
      ...TEACHER_PORTAL_BRANCH.filter((n) => can(n.permission)).map((n) => ({
        to: n.route,
        label: n.label,
        icon: n.icon,
      })),
    ];
  }
  if (role === "camp_student") {
    return [
      ...STUDENT_PORTAL_BRANCH.filter((n) => can(n.permission)).map((n) => ({
        to: n.route,
        label: n.label,
        icon: n.icon,
      })),
    ];
  }
  const branchKey = BRANCH_OF_ROLE[role];
  if (branchKey) {
    // Finance, Hostel and Transport accounts: their own workspace group only.
    // There is no top-level "Overview" any more; it pointed at the legacy page.
    return branchGroup(branchKey);
  }
  if (role === "parent") {
    return [
      { kind: "link", to: "/parent/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { kind: "link", to: "/parent/academics", label: "Academics", icon: BookOpen },
      { kind: "link", to: "/parent/exams", label: "Exams", icon: GraduationCap },
      { kind: "link", to: "/parent/fees", label: "Fees", icon: Wallet },
      { kind: "link", to: "/parent/safety", label: "Safety", icon: ShieldCheck },
      { kind: "link", to: "/parent/communication", label: "Communication", icon: MessageCircle },
      { kind: "link", to: "/parent/profile", label: "Profile", icon: Settings },
    ];
  }
  // The Superadmin has their own grouping; the Admin's menu never holds the Administration keys.
  return role === "superadmin" ? superadminSidebar(can) : adminSidebar(can);
}

export interface CampusWorkspaceShellProps {
  role: CampusRoleKey;
  institutionId: number;
  institutionName: string;
  children: React.ReactNode;
}

export function CampusWorkspaceShell({
  role,
  institutionId,
  institutionName,
  children,
}: CampusWorkspaceShellProps) {
  const location = useLocation();
  const isDev = import.meta.env.DEV;
  const [preview, setPreview] = React.useState<CampusRoleKey | null>(null);
  const effectiveRole = preview ?? role;

  const limits = usePermissionsVersion();
  const can = React.useCallback(
    (p: PermissionKey) => hasPermission(effectiveRole, p),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `limits` rebuilds the menu when saved role limits change
    [effectiveRole, limits],
  );

  const nav = React.useMemo(
    () => itemsForRole(effectiveRole, institutionId, can),
    [effectiveRole, institutionId, can],
  );

  // Breadcrumbs: Workspace > Page, matched from the active path.
  const crumbs = React.useMemo(() => {
    const flat = nav.flatMap((item) =>
      "children" in item && Array.isArray(item.children) ? item.children : [item],
    );
    const match = flat.find(
      (item) => "to" in item && location.pathname.startsWith(item.to as string),
    );
    const label = match && "label" in match ? match.label : "Overview";
    return label === "Overview"
      ? [institutionName]
      : [institutionName, label];
  }, [nav, location.pathname, institutionName]);

  const wsRole =
    effectiveRole === "superadmin"
      ? "camp_superadmin"
      : effectiveRole === "admin"
        ? "camp_admin"
        : effectiveRole === "camp_teacher"
          ? "camp_teacher"
          : effectiveRole === "camp_student"
            ? "camp_student"
            : effectiveRole === "finance"
              ? "camp_finance"
              : effectiveRole === "hostel"
                ? "camp_warden"
                : "camp_manager";

  return (
    <div data-role-preview={isDev && preview ? preview : undefined}>
      <CampusImpersonationBanner />
      {isImpersonating() ? <div aria-hidden className="h-10" /> : null}
      {isDev ? (
        <div className="flex items-center gap-2 border-b border-ink-900/10 bg-limestone-100 px-4 py-1.5 text-xs text-ink-600">
          <span className="font-mono uppercase tracking-wider">Preview as</span>
          <select
            value={preview ?? effectiveRole}
            onChange={(e) => setPreview(e.target.value as CampusRoleKey)}
            className="rounded-pill border border-ink-900/15 bg-white px-2 py-1"
            aria-label="Role preview switcher"
          >
            {(Object.keys(CAMPUS_ROLE_LABELS) as CampusRoleKey[]).map((key) => (
              <option key={key} value={key}>
                {CAMPUS_ROLE_LABELS[key]}
              </option>
            ))}
          </select>
          <span className="text-ink-400">dev only — stripped in production</span>
        </div>
      ) : null}
      <nav aria-label="Breadcrumb" className="px-4 py-2 text-xs text-ink-500">
        {crumbs.map((c, i) => (
          <span key={`${c}-${i}`}>
            {i > 0 ? <span className="mx-1 text-ink-300">›</span> : null}
            <span className={i === crumbs.length - 1 ? "text-ink-800" : undefined}>{c}</span>
          </span>
        ))}
      </nav>
      <DashboardWorkspace items={nav} role={wsRole as never} homeTo={effectiveRole === "superadmin" ? "/superadmin/dashboard" : "/institutions"}>
        {role === "admin" && !preview ? <SeatWarning /> : null}
        {children}
      </DashboardWorkspace>
    </div>
  );
}
