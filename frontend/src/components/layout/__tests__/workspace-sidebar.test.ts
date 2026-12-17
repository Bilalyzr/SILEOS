import { describe, expect, it } from "vitest";
import { itemsForRole } from "../CampusWorkspaceShell";
import { hasPermission } from "@/config/permissions";
import type { CampusRoleKey } from "@/config/roles";

const items = (role: CampusRoleKey) => itemsForRole(role, 5, (p) => hasPermission(role, p));
const labels = (role: CampusRoleKey) => items(role).map((i) => i.label);

describe("workspace sidebar has no legacy Overview", () => {
  it.each(["finance", "hostel", "manager", "camp_teacher", "camp_student"] as const)("%s", (role) => {
    expect(labels(role)).not.toContain("Overview");
    expect(JSON.stringify(items(role))).not.toContain("/overview");
  });
  it("finance, hostel and transport show only their own group", () => {
    expect(labels("finance")).toEqual(["Finance"]);
    expect(labels("hostel")).toEqual(["Hostel"]);
    expect(labels("manager")).toEqual(["Transport"]);
  });
  it("admin and superadmin start at the Campus executive dashboard, not the legacy page", () => {
    for (const role of ["admin", "superadmin"] as const) {
      const first = items(role)[0] as { to: string; label: string };
      expect(first.label).toBe("Executive dashboard");
      expect(first.to).toBe("/executive/dashboard");
    }
  });
});
