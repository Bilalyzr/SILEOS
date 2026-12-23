import { describe, it, expect } from "vitest";
import { campRoleLabel, isCampOnlyRole } from "../camp-roles";
import { roleHomePath, isNonStudentRole } from "../role-routing";

describe("Camp roles", () => {
  it("labels Campus roles Camp-Teacher, Camp-Parent and Camp-Student", () => {
    expect(campRoleLabel("teacher")).toBe("Camp-Teacher");
    expect(campRoleLabel("camp_student")).toBe("Camp-Student");
    expect(campRoleLabel("parent")).toBe("Camp-Parent");
    expect(campRoleLabel("camp_parent")).toBe("Camp-Parent");
    expect(campRoleLabel("admin")).toBe("Camp-Admin")
    expect(campRoleLabel("camp_admin")).toBe("Camp-Admin");
    expect(campRoleLabel("camp_superadmin")).toBe("Campus Superadmin");
  });
  const CAMPUS_HOME: Record<string, string> = {
    camp_admin: "/executive/dashboard", camp_superadmin: "/superadmin/dashboard", camp_parent: "/institutions", camp_transport: "/institutions",
    camp_teacher: "/teacher/dashboard", camp_student: "/student/dashboard", camp_finance: "/finance/dashboard", camp_warden: "/hostel/dashboard", camp_manager: "/transport/dashboard",
  }
  it("treats Camp accounts as Campus-only and routes them to Campus, never the LMS", () => {
    for (const role of ["camp_admin", "camp_teacher", "camp_parent", "camp_student", "camp_finance", "camp_warden", "camp_transport", "camp_manager", "camp_superadmin"]) {
      expect(isCampOnlyRole(role)).toBe(true)
      expect(isNonStudentRole(role)).toBe(true)
      // Each account has its own Campus home; the admins keep the executive workspace.
      expect(roleHomePath(role)).toBe(CAMPUS_HOME[role])
    }
    expect(isCampOnlyRole("campus_admin")).toBe(false) // retired 2026-12-03
    expect(isCampOnlyRole("student")).toBe(false)
    expect(isCampOnlyRole("instructor")).toBe(false)
  })
})
