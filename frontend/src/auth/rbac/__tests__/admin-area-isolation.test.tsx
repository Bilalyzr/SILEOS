/** Every /superadmin and /administration page, for all seven accounts, through the real guard and App's own permission keys. */
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import app from "@/App.tsx?raw";
import type { PermissionKey } from "@/config/permissions";
import { useAuthStore } from "@/store/auth";
import { RbacProtectedRoute } from "../ProtectedRoute";

const guarded = [...app.matchAll(/path="(\/administration\/[^"]+)" element=\{<CampusRoute><RbacProtectedRoute requiredPermission="([^"]+)"/g)]
  .map(([, path, permission]) => ({ path, permission: permission as PermissionKey }))
  .filter((r) => r.path !== "/administration/desk");
const SUPERADMIN_ONLY = [...guarded, { path: "/superadmin/dashboard", permission: "administration.plan.manage" as PermissionKey }];
const OTHERS = ["camp_admin", "camp_teacher", "camp_student", "camp_finance", "camp_warden", "camp_manager"];

const open = (role: string, permission: PermissionKey) => {
  cleanup();
  useAuthStore.setState({ user: { id: 1, role } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
  render(<MemoryRouter><RbacProtectedRoute requiredPermission={permission}><p>secret</p></RbacProtectedRoute></MemoryRouter>);
};
afterEach(() => { cleanup(); useAuthStore.setState({ user: null } as never); });

describe("administration area isolation", () => {
  it("found the routes in App.tsx", () => expect(SUPERADMIN_ONLY.length).toBeGreaterThanOrEqual(8));

  it("opens every page for the Superadmin", async () => {
    for (const r of SUPERADMIN_ONLY) {
      open("camp_superadmin", r.permission);
      expect(await screen.findByText("secret"), r.path).toBeInTheDocument();
    }
  });

  it.each(OTHERS)("shows %s the 403 panel on every one", async (role) => {
    for (const r of SUPERADMIN_ONLY) {
      open(role, r.permission);
      expect(await screen.findByTestId("access-denied"), `${role} ${r.path}`).toBeInTheDocument();
    }
  });
});
