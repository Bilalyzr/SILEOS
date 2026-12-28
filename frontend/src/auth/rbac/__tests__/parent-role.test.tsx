import { afterEach, describe, expect, it } from "vitest";
import { normalizeCampusRole } from "@/config/roles";
import { ALL_PERMISSIONS, hasPermission } from "@/config/permissions";
import { resolveLandingRoute } from "@/auth/rbac/login-redirect";
import { roleHomePath } from "@/utils/role-routing";
import { itemsForRole } from "@/components/layout/CampusWorkspaceShell";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ParentEntry } from "@/components/routing/ParentEntry";
import { useAuthStore } from "@/store/auth";

afterEach(() => { cleanup(); useAuthStore.setState({ user: null } as never); });

describe("Camp-Parent role", () => {
  it.each(["camp_parent", "CAMP-PARENT", "Camp Parent", "parent", "guardian"])("reads %s as the parent, never as a student", (raw) => {
    expect(normalizeCampusRole(raw)).toBe("parent");
  });

  it("lands on the parent dashboard from sign-in and from the home link", () => {
    expect(resolveLandingRoute("camp_parent")).toBe("/parent/dashboard");
    expect(roleHomePath("camp_parent")).toBe("/parent/dashboard");
  });

  it("holds the parent portal and nothing else", () => {
    expect(ALL_PERMISSIONS.filter((p) => hasPermission("parent", p))).toEqual(["parent.portal.view"]);
  });

  it("sees only its own pages and profile in the sidebar", () => {
    const nav = itemsForRole("parent", 1, (p) => hasPermission("parent", p));
    expect(nav.map((n) => ("to" in n ? n.to : ""))).toEqual(["/parent/dashboard", "/parent/academics", "/parent/exams", "/parent/fees", "/parent/safety", "/parent/communication", "/parent/profile"]);
  });

  const at = (role: string) => {
    useAuthStore.setState({ user: { id: 1, role } } as never);
    render(
      <MemoryRouter initialEntries={["/parent"]}><Routes>
        <Route path="/parent" element={<ParentEntry><div>lms guardian page</div></ParentEntry>} />
        <Route path="/parent/dashboard" element={<div>campus portal</div>} />
      </Routes></MemoryRouter>,
    );
  };
  it("moves a Camp-Parent off the LMS page and leaves an LMS parent on it", () => {
    at("camp_parent");
    expect(screen.getByText("campus portal")).toBeTruthy();
    cleanup();
    at("parent");
    expect(screen.getByText("lms guardian page")).toBeTruthy();
  });
});
