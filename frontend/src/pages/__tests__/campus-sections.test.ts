import { describe, expect, it } from "vitest";
import { sectionsForRole } from "../institutions";

const keys = (role?: string) => sectionsForRole(role).map((s) => s.key);

describe("campus sidebar by institution role", () => {
  it("owner and admin see every page (they manage students through People, not My students)", () => {
    expect(keys("owner")).toHaveLength(18); // "students" is teacher/parent only
    expect(keys("admin")).toEqual(keys("owner"));
  });
  it("teacher sees staff pages but no admissions, finance, plan, settings or trust", () => {
    const k = keys("teacher");
    expect(k).toEqual(expect.arrayContaining(["people", "staff", "exams", "reports", "students"]));
    for (const hidden of ["admissions", "finance", "plan", "settings", "trust"]) {
      expect(k).not.toContain(hidden);
    }
  });
  it("a Camp-Parent manages students only — no campus-life or admin pages", () => {
    const k = keys("parent");
    expect(k).toEqual(["overview", "students"]);
    for (const hidden of [
      "admissions", "finance", "people", "batches", "courses", "reports",
      "academics", "exams", "staff", "transport", "hostel", "resources",
      "plan", "settings", "trust",
    ]) {
      expect(k).not.toContain(hidden);
    }
  });
  it("student sees only own-data pages", () => {
    const k = keys("student");
    expect(k).toEqual(expect.arrayContaining(["overview", "finance", "exams", "transport", "hostel"]));
    for (const hidden of ["admissions", "people", "students", "staff", "plan", "settings", "trust"]) {
      expect(k).not.toContain(hidden);
    }
  });
  it("the operations manager runs everything except Settings, Plan and Trust", () => {
    const k = keys("manager");
    expect(k).toEqual(expect.arrayContaining([
      "overview", "admissions", "finance", "people", "students", "batches",
      "staff", "transport", "hostel", "exams",
    ]));
    for (const hidden of ["settings", "plan", "trust"]) {
      expect(k).not.toContain(hidden);
    }
  });
  it("no role means only the public-to-members pages", () => {
    expect(keys(undefined)).not.toContain("settings");
  });
});

describe("service roles open their own page and the shared pages only", () => {
  it("finance: fees and hostel fees, nothing else of the campus", () => {
    expect(keys("finance")).toEqual(["overview", "today", "daily", "finance", "hostel", "resources"]);
  });
  it("warden: hostel only", () => {
    expect(keys("warden")).toEqual(["overview", "today", "daily", "hostel", "resources"]);
  });
  it("transport: transport only", () => {
    expect(keys("transport")).toEqual(["overview", "today", "daily", "transport", "resources"]);
  });
  it("none of them can open people, admissions, plan, settings or trust", () => {
    for (const role of ["finance", "warden", "transport"]) {
      for (const hidden of ["people", "admissions", "plan", "settings", "trust", "staff", "exams", "courses"]) {
        expect(keys(role)).not.toContain(hidden);
      }
    }
  });
});
