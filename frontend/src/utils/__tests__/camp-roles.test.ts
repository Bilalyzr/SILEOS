import { describe, it, expect } from "vitest";
import { campRoleLabel, isCampOnlyRole } from "../camp-roles";
import { roleHomePath, isNonStudentRole } from "../role-routing";

describe("Camp roles", () => {
  it("labels Campus roles Camp-Teacher and Camp-Student", () => {
    expect(campRoleLabel("teacher")).toBe("Camp-Teacher");
    expect(campRoleLabel("camp_student")).toBe("Camp-Student");
    expect(campRoleLabel("admin")).toBe("Camp-Admin")
    expect(campRoleLabel("camp_admin")).toBe("Camp-Admin");
  });
  it("treats Camp accounts as Campus-only and routes them to Campus, never the LMS", () => {
    for (const role of ["camp_admin", "camp_teacher", "camp_student", "campus_admin"]) {
      expect(isCampOnlyRole(role)).toBe(true)
      expect(isNonStudentRole(role)).toBe(true)
      expect(roleHomePath(role)).toBe("/institutions")
    }
    expect(isCampOnlyRole("student")).toBe(false)
    expect(isCampOnlyRole("instructor")).toBe(false)
  })
})
