import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ALL_PERMISSIONS, hasPermission } from "@/config/permissions";
import { TEACHER_PORTAL_BRANCH } from "@/config/navigation";
import { resolveLandingRoute } from "@/auth/rbac/login-redirect";
import { useAuthStore } from "@/store/auth";
import { itemsForRole } from "@/components/layout/CampusWorkspaceShell";
import { OwnHomeRedirect, LegacyCampusRedirect } from "../legacy-campus-redirect";
import { HomeEntry } from "../home-entry";
import { TeacherRedirect } from "../teacher-redirect";

afterEach(() => { cleanup(); useAuthStore.setState({ user: null } as never); });

const EXPECTED = [
  ["Dashboard", "/teacher/dashboard"], ["Timetable & Attendance", "/teacher/academics"], ["Courses & Assignments", "/teacher/courses"],
  ["My Batches & Students", "/teacher/batches"], ["Exams & Grading", "/teacher/exams"], ["Student Progress", "/teacher/progress"],
  ["Resources & Bookings", "/teacher/resources"], ["Parent Desk", "/guardian-desk"], ["My Leave & Profile", "/teacher/profile"],
];

describe("camp_teacher sidebar", () => {
  it("shows exactly the nine dedicated pages, in order, and no legacy items", () => {
    const items = itemsForRole("camp_teacher", 7, (p) => hasPermission("camp_teacher", p));
    expect(items.map((i) => [i.label, (i as { to: string }).to])).toEqual(EXPECTED);
    expect(TEACHER_PORTAL_BRANCH.map((n) => n.label)).toEqual(EXPECTED.map((e) => e[0]));
    const labels = items.map((i) => i.label).join("|");
    expect(labels).not.toMatch(/Overview|Campus dashboard|Today|Daily campus/);
  });
  it("lands a camp_teacher on /teacher/dashboard after sign-in", () => {
    expect(resolveLandingRoute("camp_teacher")).toBe("/teacher/dashboard");
  });
});

describe("legacy addresses", () => {
  const mount = (start: string, role: string) => {
    useAuthStore.setState({ user: { id: 1, role } } as never);
    return render(
      <MemoryRouter initialEntries={[start]}>
        <Routes>
          {["/overview", "/today", "/daily-campus", "/campus-dashboard"].map((p) => <Route key={p} path={p} element={<OwnHomeRedirect />} />)}
          <Route path="/" element={<HomeEntry><p>public home</p></HomeEntry>} />
          <Route path="/institutions" element={<LegacyCampusRedirect><p>legacy campus page</p></LegacyCampusRedirect>} />
          <Route path="/academics/dashboard" element={<TeacherRedirect to="/teacher/academics"><p>json stub</p></TeacherRedirect>} />
          <Route path="/teacher/dashboard" element={<p>teacher dashboard</p>} />
          <Route path="/teacher/academics" element={<p>teacher academics</p>} />
        </Routes>
      </MemoryRouter>,
    );
  };
  it.each(["/overview", "/today", "/daily-campus", "/campus-dashboard", "/", "/institutions"])("%s sends a camp_teacher to /teacher/dashboard", (start) => {
    mount(start, "camp_teacher");
    expect(screen.getByText("teacher dashboard")).toBeTruthy();
  });
  it("keeps the public home page for visitors and other roles", () => {
    mount("/", "camp_student");
    expect(screen.getByText("public home")).toBeTruthy();
  });
  it("turns an admin-workspace address into the teacher's own page", () => {
    mount("/academics/dashboard", "camp_teacher");
    expect(screen.getByText("teacher academics")).toBeTruthy();
    cleanup();
    mount("/academics/dashboard", "camp_admin");
    expect(screen.getByText("json stub")).toBeTruthy();
  });
});

describe("camp_teacher front-end permission boundary", () => {
  it("holds no finance, hostel, transport, admissions or administration permission", () => {
    const held = ALL_PERMISSIONS.filter((p) => /^(finance|hostel|transport|admissions|administration)\./.test(p) && hasPermission("camp_teacher", p));
    expect(held).toEqual([]);
  });
  it("holds the permission behind each of its nine pages", () => {
    for (const n of TEACHER_PORTAL_BRANCH) expect(hasPermission("camp_teacher", n.permission)).toBe(true);
  });
});
