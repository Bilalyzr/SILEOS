/**
 * Seven-role route guards (Campus OS RBAC QA).
 *
 * Each account's session role string goes through the real RbacProtectedRoute. A
 * workspace opens when the role's sidebar lists it, and otherwise shows the 403 panel.
 * The expectations are written out from the sidebar (branchesForRole) for the seven roles.
 */
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { useAuthStore } from "@/store/auth";
import { RbacProtectedRoute } from "../ProtectedRoute";
import { WORKSPACE_BRANCHES, TEACHER_PORTAL_BRANCH, STUDENT_PORTAL_BRANCH } from "@/config/navigation";
import { hasPermission } from "@/config/permissions";
import { itemsForRole } from "@/components/layout/CampusWorkspaceShell";
import type { CampusRoleKey } from "@/config/roles";
import type { PermissionKey } from "@/config/permissions";

/** The session strings the backend sends for each of the eight accounts. */
const SESSION: Record<CampusRoleKey, string> = {
  superadmin: "camp_superadmin",
  admin: "camp_admin",
  camp_teacher: "camp_teacher",
  camp_student: "camp_student",
  finance: "camp_finance",
  hostel: "camp_warden",
  manager: "camp_manager",
  parent: "camp_parent",
};

const setSession = (role?: string) =>
  useAuthStore.setState({
    user: role ? ({ id: 1, role } as never) : null,
    isAuthenticated: !!role,
    isLoading: false,
    hasResolvedAuth: true,
  } as never);

afterEach(() => {
  cleanup();
  setSession(undefined);
});

function renderGuard(path: string, permission: PermissionKey) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path={path}
          element={
            <RbacProtectedRoute requiredPermission={permission}>
              <div>secret workspace</div>
            </RbacProtectedRoute>
          }
        />
        <Route path="/campus/login" element={<div>campus sign in</div>} />
        <Route path="*" element={<div>home</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("every link the sidebar shows opens for that role", () => {
  const ALL_ITEMS = [
    ...WORKSPACE_BRANCHES.flatMap((b) => b.items),
    ...TEACHER_PORTAL_BRANCH,
    ...STUDENT_PORTAL_BRANCH,
  ];
  const resolve = (route: string) => route.replace(":institutionId", "1");
  for (const role of Object.keys(SESSION) as CampusRoleKey[]) {
    it(`${role}: every sidebar link is a page the guard opens`, async () => {
      const shown = itemsForRole(role, 1, (p) => hasPermission(role, p)).flatMap((node) => {
        const group = node as { children?: { to: string }[] };
        return group.children ?? [node as { to: string }];
      });
      expect(shown.length, `${role} has no sidebar links`).toBeGreaterThan(0);
      for (const link of shown) {
        // Pages outside the workspace branches, as App.tsx guards them.
        const PAGES: Record<string, PermissionKey> = {
          "/parent/dashboard": "parent.portal.view", "/parent/communication": "parent.portal.view", "/parent/profile": "parent.portal.view", "/parent/academics": "parent.portal.view", "/parent/exams": "parent.portal.view", "/parent/fees": "parent.portal.view", "/parent/safety": "parent.portal.view",
          "/superadmin/dashboard": "administration.plan.manage", "/superadmin/subscriptions": "administration.plan.manage",
          "/superadmin/campus-admins": "administration.plan.manage", "/superadmin/billing": "administration.plan.manage",
          "/admin/dashboard": "administration.campussettings.view", "/executive/dashboard": "administration.campussettings.view",
          "/profile": "administration.campussettings.view", "/administration/people-access": "administration.rolematrix.manage",
          "/administration/institution": "administration.campussettings.edit", "/administration/trust-integrations": "administration.trust.manage",
          "/administration/overrides": "administration.trust.manage", "/administration/audit-logs": "administration.auditlogs.view",
          "/administration/plan-usage": "administration.plan.view",
        };
        const item = PAGES[link.to] ? { permission: PAGES[link.to] } : ALL_ITEMS.find((i) => resolve(i.route) === link.to);
        expect(item, `no permission found for ${link.to}`).toBeDefined();
        cleanup();
        setSession(SESSION[role]);
        renderGuard(link.to, item!.permission);
        expect(await screen.findByText("secret workspace"), `${role} ${link.to}`).toBeInTheDocument();
      }
    });
  }
});

describe("cross-role URLs from each dedicated workspace", () => {
  const cases: [string, CampusRoleKey, string[]][] = [
    // finance CAN view Admissions (fee handoff) and People (billing info)
    // per the 7-account matrix; it is refused the other workspaces.
    ["finance", "finance", ["hostel", "transport"]],
    ["hostel", "hostel", ["finance", "transport", "admissions", "people"]],
    ["manager", "manager", ["finance", "hostel", "admissions", "people"]],
  ];
  for (const [name, role, blockedBranches] of cases) {
    it(`${name} is refused every other workspace`, async () => {
      setSession(SESSION[role]);
      for (const key of blockedBranches) {
        cleanup();
        const branch = WORKSPACE_BRANCHES.find((b) => b.key === key)!;
        renderGuard(`/x/${key}`, branch.items[0].permission);
        expect(await screen.findByTestId("access-denied")).toBeInTheDocument();
      }
    });
  }
});

describe("Camp-Admin and the Administration keys", () => {
  const shared: PermissionKey[] = [
    "administration.plan.view", "administration.trust.view", "administration.rolematrix.view",
    "administration.auditlogs.view", "administration.campussettings.view",
  ];
  for (const key of shared) {
    it(`admin and superadmin open ${key}`, async () => {
      for (const who of [SESSION.admin, SESSION.superadmin]) {
        cleanup();
        setSession(who);
        renderGuard("/administration", key);
        expect(await screen.findByText("secret workspace")).toBeInTheDocument();
      }
    });
  }
  it("admin can never change the subscription", async () => {
    setSession(SESSION.admin);
    renderGuard("/administration", "administration.plan.manage");
    expect(await screen.findByTestId("access-denied")).toBeInTheDocument();
  });
});
