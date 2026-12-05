import { describe, expect, it } from "vitest"
import { canCreateCampusIds, isFeeOps, isHostelStaff, isManager, isStaff, isWardenOps } from "../campus-roles"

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
