import { describe, expect, it } from "vitest";
import { sectionsForRole } from "../institutions";

const keys = (role?: string) => sectionsForRole(role).map((s) => s.key);

describe("campus sidebar by institution role", () => {
  it("owner and admin see every page", () => {
    expect(keys("owner")).toHaveLength(18);
    expect(keys("admin")).toEqual(keys("owner"));
  });
  it("teacher sees staff pages but no admissions, finance, plan, settings or trust", () => {
    const k = keys("teacher");
    expect(k).toEqual(expect.arrayContaining(["people", "staff", "exams", "reports"]));
    for (const hidden of ["admissions", "finance", "plan", "settings", "trust"]) {
      expect(k).not.toContain(hidden);
    }
  });
  it("student sees only own-data pages", () => {
    const k = keys("student");
    expect(k).toEqual(expect.arrayContaining(["overview", "finance", "exams", "transport", "hostel"]));
    for (const hidden of ["admissions", "people", "staff", "plan", "settings", "trust"]) {
      expect(k).not.toContain(hidden);
    }
  });
  it("no role means only the public-to-members pages", () => {
    expect(keys(undefined)).not.toContain("settings");
  });
});
