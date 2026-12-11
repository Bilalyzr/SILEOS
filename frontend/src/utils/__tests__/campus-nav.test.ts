import { describe, expect, it } from "vitest";
import { campusNav } from "../campus-nav";
import { sectionsForRole } from "@/pages/institutions";

const flat = (role: string) =>
  campusNav(role, sectionsForRole(role), "/institutions/1").flatMap((i) =>
    i.kind === "group" ? i.children : [i],
  );
const groups = (role: string) =>
  campusNav(role, sectionsForRole(role), "/institutions/1")
    .filter((i) => i.kind === "group")
    .map((g) => g.label);

describe("campus sidebar per role", () => {
  it("every allowed page appears exactly once, none extra", () => {
    for (const role of ["owner", "admin", "manager", "teacher", "parent", "student", "finance", "warden", "transport"]) {
      // manager (Transport Manager) sees the transport workspace only.
      const to = flat(role).map((l) => l.to.split("/").pop());
      expect(to.sort()).toEqual(sectionsForRole(role).map((s) => s.key).sort());
    }
  });
  it("each role has its own groups", () => {
    expect(groups("student")).toEqual(["My learning", "My services"]);
    expect(groups("teacher")).toEqual(["Teaching", "Campus"]);
    expect(groups("parent")).toEqual(["Family"]);
    expect(groups("owner")).toEqual(["People", "Academics", "Services", "Administration"]);
    expect(groups("admin")).toEqual(groups("owner"));
    expect(groups("finance")).toEqual(["Finance"]);
    expect(groups("warden")).toEqual(["Hostel"]);
    expect(groups("transport")).toEqual(["Transport"]);
    expect(groups("manager")).toEqual(["Transport"]);
  });
  it("students get 'My ...' labels and no admin pages", () => {
    const labels = flat("student").map((l) => l.label);
    expect(labels).toEqual(expect.arrayContaining(["My fees", "My exams"]));
    expect(labels).not.toContain("Settings");
  });
  it("a Camp-Parent sees only its children page", () => {
    const labels = flat("parent").map((l) => l.label);
    expect(labels).toEqual(["Overview", "My children"]);
  });
});
