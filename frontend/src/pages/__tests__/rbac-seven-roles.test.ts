/**
 * Seven-role sidebar and account checks (Campus OS RBAC QA).
 *
 * Membership roles drive the sidebar (sectionsForRole). The superadmin acts as
 * owner in every campus, so it is checked with the owner list.
 */
import { describe, expect, it } from "vitest";
import { sectionsForRole } from "../institutions";
import { isCampOnlyRole } from "@/utils/camp-roles";

const keys = (role: string) => sectionsForRole(role).map((s) => s.key);

describe("sidebar per role", () => {
  it("finance renders only its dedicated workspace items", () => {
    expect(keys("finance")).toEqual(["overview", "today", "daily", "finance", "hostel", "resources"]);
  });

  it("Hostel (the warden membership) renders only its dedicated workspace items", () => {
    expect(keys("warden")).toEqual(["overview", "today", "daily", "hostel", "resources"]);
  });

  it("Manager (the Transport Manager) renders only the transport workspace and the shared pages", () => {
    expect(keys("manager")).toEqual(["overview", "today", "daily", "transport", "resources"]);
  });

  it("admin sees the administrative sections, including Settings, Plan and Trust", () => {
    const admin = keys("admin");
    for (const key of ["admissions", "finance", "people", "settings", "plan", "trust"]) expect(admin, key).toContain(key);
  });

  it("teacher is kept out of administration and fees", () => {
    const teacher = keys("teacher");
    for (const key of ["admissions", "finance", "settings", "plan", "trust"]) expect(teacher, key).not.toContain(key);
    expect(teacher).toContain("batches");
  });

  it("student is kept out of management pages", () => {
    const student = keys("student");
    for (const key of ["admissions", "people", "staff", "settings", "plan", "trust", "students"]) expect(student, key).not.toContain(key);
    expect(student).toContain("overview");
  });

  it("no role lists a page twice", () => {
    for (const role of ["owner", "admin", "manager", "teacher", "student", "finance", "warden", "transport"]) {
      const list = keys(role);
      expect(new Set(list).size, role).toBe(list.length);
    }
  });
});

describe("Campus accounts", () => {
  it("every one of the seven Campus sign-ins is a Campus account", () => {
    for (const role of ["camp_superadmin", "camp_admin", "camp_teacher", "camp_student", "camp_finance", "camp_warden", "camp_manager"]) {
      expect(isCampOnlyRole(role), role).toBe(true);
    }
  });

  it("LMS accounts are not Campus accounts", () => {
    for (const role of ["instructor", "student", "admin", "superadmin"]) {
      expect(isCampOnlyRole(role), role).toBe(false);
    }
  });
});
