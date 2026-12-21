import { describe, expect, it } from "vitest";
import { landingRouteFor, normalizeCampusRole } from "../roles";

describe("normalizeCampusRole (Phase A1)", () => {
  it.each([
    ["admin", "admin"], ["camp_admin", "admin"], ["CAMP-ADMIN", "admin"], ["Camp Admin", "admin"], ["owner", "admin"],
    ["camp_superadmin", "superadmin"], ["Superadmin", "camp_student"], ["super_admin", "superadmin"],
    ["camp-super-admin", "superadmin"], ["camp_super_admin", "superadmin"],
    ["camp_teacher", "camp_teacher"], ["Camp-Teacher", "camp_teacher"], ["camp_student", "camp_student"],
    ["finance", "finance"], ["Hostel", "hostel"], ["warden", "hostel"], ["Manager", "manager"], ["camp-transport", "manager"],
    ["", "camp_student"], [null, "camp_student"], ["nonsense", "camp_student"],
  ])("%s -> %s", (raw, key) => {
    expect(normalizeCampusRole(raw as string | null)).toBe(key);
  });

  it("keeps the LMS superadmin out of Campus (bare 'superadmin' is the LMS role)", () => {
    expect(normalizeCampusRole("superadmin")).toBe("camp_student");
  });

  it("lands every spelling of one account on the same route", () => {
    expect(landingRouteFor("CAMP-ADMIN")).toBe(landingRouteFor("camp_admin"));
    expect(landingRouteFor("super_admin")).toBe(landingRouteFor("camp_superadmin"));
  });
});
