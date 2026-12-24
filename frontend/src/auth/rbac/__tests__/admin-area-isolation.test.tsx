/** Every /superadmin and /administration page, for all seven accounts, through the real guard and App's own permission keys. */
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import app from "@/App.tsx?raw";
import type { PermissionKey } from "@/config/permissions";
import { useAuthStore } from "@/store/auth";
import { RbacProtectedRoute } from "../ProtectedRoute";

const guarded = [...app.matchAll(/path="(\/(?:administration|superadmin)\/[^"]+)" element=\{<CampusRoute><RbacProtectedRoute requiredPermission="([^"]+)"/g)]
  .map(([, path, permission]) => ({ path, permission: permission as PermissionKey }))
  .filter((r) => r.path !== "/administration/desk");
// Changing a subscription and the View-as log are the platform owner's alone; the rest of Administration is shared with the campus admin.
const PLATFORM_ONLY: PermissionKey[] = ["administration.plan.manage", "administration.impersonation.view"];
const PLATFORM = [...guarded.filter((r) => PLATFORM_ONLY.includes(r.permission)), { path: "/superadmin/dashboard", permission: "administration.plan.manage" as PermissionKey }];
const CAMPUS_ADMIN_PAGES = guarded.filter((r) => !PLATFORM_ONLY.includes(r.permission));
const OTHERS = ["camp_teacher", "camp_student", "camp_finance", "camp_warden", "camp_manager"];

const open = (role: string, permission: PermissionKey) => {
  cleanup();
  useAuthStore.setState({ user: { id: 1, role } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
  render(<MemoryRouter><RbacProtectedRoute requiredPermission={permission}><p>secret</p></RbacProtectedRoute></MemoryRouter>);
};
afterEach(() => { cleanup(); useAuthStore.setState({ user: null } as never); });

async function expectRole(role: string, pages: typeof guarded, allowed: boolean) {
  for (const r of pages) {
    open(role, r.permission);
    if (allowed) expect(await screen.findByText("secret"), `${role} ${r.path}`).toBeInTheDocument();
    else expect(await screen.findByTestId("access-denied"), `${role} ${r.path}`).toBeInTheDocument();
  }
}

describe("administration area isolation", () => {
  it("found the routes in App.tsx", () => {
    expect(PLATFORM.length).toBeGreaterThanOrEqual(4);
    expect(CAMPUS_ADMIN_PAGES.length).toBeGreaterThanOrEqual(6);
  });
  it("opens every page for the Superadmin", () => expectRole("camp_superadmin", [...PLATFORM, ...CAMPUS_ADMIN_PAGES], true));
  it("opens the campus pages for the campus admin, never the subscription ones", async () => {
    await expectRole("camp_admin", CAMPUS_ADMIN_PAGES, true);
    await expectRole("camp_admin", PLATFORM, false);
  });
  it.each(OTHERS)("shows %s the 403 panel on every one", (role) => expectRole(role, [...PLATFORM, ...CAMPUS_ADMIN_PAGES], false));
});
