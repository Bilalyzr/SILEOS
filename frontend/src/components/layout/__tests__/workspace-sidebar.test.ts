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
  it("admin starts at the executive dashboard and superadmin at the command dashboard, never the legacy page", () => {
    const admin = items("admin")[0] as { to: string; label: string };
    expect([admin.label, admin.to]).toEqual(["Dashboard", "/executive/dashboard"]);
    const boss = items("superadmin")[0] as { label: string; children: { to: string }[] };
    expect([boss.label, boss.children[0].to]).toEqual(["Command", "/superadmin/dashboard"]);
  });
});
