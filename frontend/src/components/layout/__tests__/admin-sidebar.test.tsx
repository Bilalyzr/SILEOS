import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { itemsForRole } from "../CampusWorkspaceShell";
import { RbacProtectedRoute } from "@/auth/rbac/ProtectedRoute";
import { hasPermission, type PermissionKey } from "@/config/permissions";
import type { CampusRoleKey } from "@/config/roles";
import { useAuthStore } from "@/store/auth";

const SESSION: Record<CampusRoleKey, string> = {
  superadmin: "camp_superadmin", admin: "camp_admin", camp_teacher: "camp_teacher", camp_student: "camp_student", finance: "camp_finance", hostel: "camp_warden", manager: "camp_manager", parent: "camp_parent",
};
const ROLES = Object.keys(SESSION) as CampusRoleKey[];
const nav = (role: CampusRoleKey) => itemsForRole(role, 5, (p) => hasPermission(role, p)) as { label: string; to?: string; children?: { label: string; to: string }[] }[];
const groups = (role: CampusRoleKey) => Object.fromEntries(nav(role).filter((n) => n.children).map((n) => [n.label, n.children!.map((c) => `${c.label} ${c.to}`)]));
const flat = (role: CampusRoleKey) => nav(role).flatMap((n) => (n.children ? n.children.map((c) => c.label) : [n.label]));
afterEach(() => { cleanup(); useAuthStore.setState({ user: null } as never); });

const ADMIN_GROUPS = {
  "Core Operations": ["Approvals Hub /approvals/desk", "Admissions /admissions/desk", "People & Certificates /people/desk", "Batches & Programs /batches/desk", "Staff & HR /staff/desk", "Parent Desk /guardian-desk"],
  "Academic Control": ["Academics & Timetable /academics/desk", "Exams & Results /exams/desk", "Resources & Notices /resources/desk"],
  "Department Oversight": ["Finance /finance/dashboard", "Hostel /hostel/dashboard", "Transport /transport/dashboard"],
  "Campus Administration": ["People & Access /administration/people-access", "Campus Settings /administration/desk", "Institution /administration/institution",
    "Integrations /administration/trust-integrations", "Critical Overrides /administration/overrides", "Audit Logs /administration/audit-logs",
    "Plan & Usage /administration/plan-usage", "My Profile /profile"],
};

describe("admin sidebar", () => {
  it("is Dashboard plus four named groups, in order", () => {
    expect(nav("admin")[0]).toMatchObject({ label: "Dashboard", to: "/admin/dashboard" });
    expect(nav("admin").slice(1).map((n) => n.label)).toEqual(Object.keys(ADMIN_GROUPS));
    expect(groups("admin")).toEqual(ADMIN_GROUPS);
  });
  it("gives the SILEOS Superadmin only the subscription pages and their profile", () => {
    expect(nav("superadmin").map((n) => `${n.label} ${n.to}`)).toEqual([
      "Subscription Dashboard /superadmin/dashboard", "Plans & Entitlements /superadmin/subscriptions",
      "Connected Campus Admin /superadmin/campus-admins", "Billing & Logs /superadmin/billing", "My Profile /profile",
    ]);
  });
  it("has no legacy Overview, Today, Daily campus or Campus dashboard entry for either admin role", () => {
    for (const role of ["admin", "superadmin"] as const) {
      const text = JSON.stringify(nav(role).map((n) => [n.label, n.to, n.children?.map((c) => [c.label, c.to])]));
      for (const legacy of ["Overview", "Today", "Daily campus", "Campus dashboard", "Executive dashboard", "/overview", "/today", "/daily-campus", "/campus-dashboard", "/institutions"]) expect(text).not.toContain(legacy);
    }
  });
});

describe("role isolation", () => {
  const sidebars: Record<CampusRoleKey, string[]> = {
    superadmin: [], admin: [], camp_teacher: ["Dashboard"], camp_student: ["Dashboard"], finance: ["Finance"], hostel: ["Hostel"], manager: ["Transport"], parent: ["Dashboard", "Attendance & Academics", "Exams & Progress", "Fees & Payments", "Hostel & Transport", "PTM & Notices"],
  };
  it("the six non-admin roles never see an admin entry", () => {
    for (const role of ["camp_teacher", "camp_student", "finance", "hostel", "manager", "parent"] as const) {
      const text = flat(role).join("|");
      for (const admin of ["Approvals Hub", "Admissions", "Staff & HR", "Campus Settings", "Plan & Usage", "People & Access", "Audit Logs"]) expect(text, `${role} sees ${admin}`).not.toContain(admin);
      expect(flat(role).length).toBeGreaterThan(0);
    }
    expect(sidebars.finance).toEqual(["Finance"]);
  });

  const guard = (path: string, permission: PermissionKey) => render(
    <MemoryRouter initialEntries={[path]}><Routes>
      <Route path={path} element={<RbacProtectedRoute requiredPermission={permission}><div>opened</div></RbacProtectedRoute>} />
      <Route path="*" element={<div>home</div>} />
    </Routes></MemoryRouter>,
  );
  const PAGES: [string, PermissionKey, CampusRoleKey[]][] = [
    ["/superadmin/subscriptions", "administration.plan.manage", ["superadmin"]],
    ["/administration/plan-usage", "administration.plan.view", ["superadmin", "admin"]],
    ["/administration/people-access", "administration.rolematrix.manage", ["superadmin", "admin"]],
    ["/administration/audit-logs", "administration.auditlogs.view", ["superadmin", "admin"]],
  ];
  it.each(ROLES)("%s: administration pages open only for the accounts that own them", async (role) => {
    for (const [path, perm, allowed] of PAGES) {
      cleanup();
      useAuthStore.setState({ user: { id: 1, role: SESSION[role] } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
      guard(path, perm);
      if (allowed.includes(role)) expect(await screen.findByText("opened")).toBeTruthy();
      else expect(await screen.findByTestId("access-denied"), `${role} ${path}`).toBeTruthy();
    }
  });
  it.each(ROLES)("%s: the executive dashboard opens only for the admin and Superadmin", async (role) => {
    useAuthStore.setState({ user: { id: 1, role: SESSION[role] } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
    guard("/executive/dashboard", "administration.campussettings.view");
    if (role === "superadmin" || role === "admin") expect(await screen.findByText("opened")).toBeTruthy();
    else expect(await screen.findByTestId("access-denied")).toBeTruthy();
  });
});

describe("unified SILEOS 404 and 403", () => {
  it("renders the branded 404 and the 403 panel", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const { NotFoundPage } = await import("@/pages/status/NotFoundPage");
    render(<MemoryRouter><NotFoundPage homeRoute="/executive/dashboard" isAuthenticated onNavigate={() => {}} /></MemoryRouter>);
    expect(document.body.textContent).toMatch(/404|not found|unmapped/i);
    cleanup();
    const { AccessDenied } = await import("@/auth/rbac/AccessDenied");
    render(<MemoryRouter><AccessDenied permission="administration.plan.manage" /></MemoryRouter>);
    expect(screen.getByTestId("access-denied").textContent).toContain("administration.plan.manage");
  });
});

describe("legacy pages redirect a campus admin to the dashboard", () => {
  it("sends camp_admin from /institutions and the retired aliases, but leaves the Superadmin picker alone", async () => {
    const { LegacyCampusRedirect, OwnHomeRedirect } = await import("@/components/routing/legacy-campus-redirect");
    const tree = (start: string) => render(
      <MemoryRouter initialEntries={[start]}><Routes>
        <Route path="/institutions" element={<LegacyCampusRedirect adminToDashboard><p>legacy campus page</p></LegacyCampusRedirect>} />
        {["/overview", "/today", "/daily-campus", "/campus-dashboard"].map((p) => <Route key={p} path={p} element={<OwnHomeRedirect />} />)}
        <Route path="/admin/dashboard" element={<p>executive dashboard</p>} />
      </Routes></MemoryRouter>,
    );
    useAuthStore.setState({ user: { id: 1, role: "camp_admin" } as never });
    for (const path of ["/institutions", "/overview", "/today", "/daily-campus", "/campus-dashboard"]) {
      cleanup();
      tree(path);
      expect(screen.getByText("executive dashboard"), path).toBeTruthy();
    }
    cleanup();
    useAuthStore.setState({ user: { id: 1, role: "camp_superadmin" } as never });
    tree("/institutions");
    expect(screen.getByText("legacy campus page")).toBeTruthy();
  });
});

describe("receipt reversal is a campus-admin override", () => {
  it("belongs to the admin, not to the platform owner or other campus roles", () => {
    expect(hasPermission("admin", "finance.receipts.reverse")).toBe(true);
    for (const r of ["superadmin", "finance", "camp_teacher", "camp_student", "hostel", "manager"] as const) expect(hasPermission(r, "finance.receipts.reverse")).toBe(false);
  });
});
