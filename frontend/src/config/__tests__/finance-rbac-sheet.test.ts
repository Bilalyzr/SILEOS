import { describe, expect, it } from "vitest";
import { hasPermission } from "@/config/permissions";

/** Pins the finance RBAC sheet: finance records/pays, management approves,
 *  students stay on the self-service portal, hostel/manager see no workspace. */
describe("finance RBAC sheet", () => {
  it("admin and finance open Fee Structures & Reports; the platform owner does not", () => {
    expect(hasPermission("admin", "finance.reports.export")).toBe(true);
    expect(hasPermission("superadmin", "finance.reports.export")).toBe(false);
    expect(hasPermission("finance", "finance.reports.export")).toBe(true);
  });

  it("only management holds the approve keys (maker-checker)", () => {
    for (const key of ["finance.concessions.approve", "finance.refunds.approve", "finance.expenses.approve"] as const) {
      expect(hasPermission("admin", key)).toBe(true);
      expect(hasPermission("superadmin", key)).toBe(false);
      expect(hasPermission("finance", key)).toBe(false);
    }
    expect(hasPermission("finance", "finance.expenses.manage")).toBe(true);
    expect(hasPermission("finance", "finance.refunds.manage")).toBe(true);
  });

  it("students have no staff finance workspace but keep My fees", () => {
    for (const key of ["finance.reports.view", "finance.invoices.view", "finance.fees.collect", "finance.dues.view"] as const) {
      expect(hasPermission("camp_student", key)).toBe(false);
    }
    expect(hasPermission("camp_student", "finance.fees.view")).toBe(true);
  });

  it("hostel and manager get only the read-only clearance badge", () => {
    expect(hasPermission("hostel", "hostel.feestatus.badge")).toBe(true);
    expect(hasPermission("manager", "transport.riderfees.badge")).toBe(true);
    for (const role of ["hostel", "manager"] as const) {
      expect(hasPermission(role, "finance.reports.view")).toBe(false);
      expect(hasPermission(role, "finance.fees.view")).toBe(false);
    }
  });
});
