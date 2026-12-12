import { describe, expect, it } from "vitest"
import { canCreateCampusIds, isFeeOps, isHostelStaff, isManager, isServiceRole, isStaff, isWardenOps } from "../campus-roles"

const ROLES = ["owner", "admin", "teacher", "parent", "student", "finance", "warden", "transport"]
const who = (fn: (r: string) => boolean) => ROLES.filter(fn)

describe("campus role groups", () => {
  it("match the backend groups", () => {
    expect(who(isManager)).toEqual(["owner", "admin"])
    expect(who(isStaff)).toEqual(["owner", "admin", "teacher"])
    expect(who(isFeeOps)).toEqual(["owner", "admin", "finance"])
    expect(who(isWardenOps)).toEqual(["owner", "admin", "warden"])
    expect(who(isHostelStaff)).toEqual(["owner", "admin", "teacher", "warden"])
    expect(who(canCreateCampusIds)).toEqual(["owner", "admin", "teacher", "parent"])
  })
  it("refuse a missing role", () => {
    expect([isManager(undefined), isStaff(null), isFeeOps("")]).toEqual([false, false, false])
  })
})

describe("service roles", () => {
  it("are the four roles that run one service", () => {
    const roles = ["owner", "admin", "teacher", "student", "parent", "finance", "warden", "transport", "manager"];
    expect(roles.filter((r) => isServiceRole(r))).toEqual(["finance", "warden", "transport", "manager"]);
    expect([isServiceRole(undefined), isServiceRole(null), isServiceRole("")]).toEqual([false, false, false]);
  })
})
