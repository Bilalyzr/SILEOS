import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { useAuthStore } from "@/store/auth";
import { hasPermission, type PermissionKey } from "@/config/permissions";
import { HomeEntry } from "@/components/routing/home-entry";
import { LegacyCampusRedirect, OwnHomeRedirect } from "@/components/routing/legacy-campus-redirect";
import { PARENT_CAMPUS_NAV } from "@/components/layout/parent-nav";
import { itemsForRole } from "@/components/layout/CampusWorkspaceShell";

afterEach(() => { cleanup(); useAuthStore.setState({ user: null } as never); });

const open = (path: string) => {
  useAuthStore.setState({ user: { id: 1, role: "camp_parent" } } as never);
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<HomeEntry><p>public home</p></HomeEntry>} />
        {["/overview", "/today", "/daily-campus", "/campus-dashboard"].map((p) => <Route key={p} path={p} element={<OwnHomeRedirect />} />)}
        <Route path="/institutions" element={<LegacyCampusRedirect adminToDashboard><p>legacy page</p></LegacyCampusRedirect>} />
        <Route path="/institutions/:id/*" element={<LegacyCampusRedirect><p>legacy page</p></LegacyCampusRedirect>} />
        <Route path="/parent/dashboard" element={<p>parent dashboard</p>} />
      </Routes>
    </MemoryRouter>,
  );
};

describe("camp_parent entry points", () => {
  it.each(["/", "/overview", "/today", "/daily-campus", "/campus-dashboard", "/institutions", "/institutions/3/overview"])("%s lands on the parent dashboard", (path) => {
    open(path);
    expect(screen.getByText("parent dashboard")).toBeTruthy();
  });

  it("has exactly the six parent pages in the menu", () => {
    const nav = itemsForRole("parent", 1, () => true);
    expect(nav).toEqual(PARENT_CAMPUS_NAV);
    expect(nav.map((n) => ("to" in n ? n.to : ""))).toEqual(
      ["dashboard", "academics", "exams", "fees", "safety", "communication"].map((p) => `/parent/${p}`));
  });

  it("holds the parent permission and none of the other portals'", () => {
    expect(hasPermission("parent", "parent.portal.view")).toBe(true);
    for (const key of ["administration.campussettings.view", "administration.rolematrix.manage", "profile.view.view"] as PermissionKey[]) {
      expect(hasPermission("parent", key)).toBe(false);
    }
  });
});
