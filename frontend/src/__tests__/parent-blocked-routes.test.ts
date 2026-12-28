import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { hasPermission, type PermissionKey } from "@/config/permissions";

/**
 * Every route under another portal must turn a Camp-Parent away: by a permission the parent does not hold, or by a
 * ProtectedRoute that refuses Campus accounts. Read from App.tsx, so a new unguarded route fails here.
 */
const source = readFileSync(resolve(__dirname, "../App.tsx"), "utf8");
const PORTALS = /^\/(admin|superadmin|administration|finance|hostel|transport|teacher|student)(\/|$)/;
const routes = source.split(/(?=<Route[\s>])/).flatMap((chunk) => {
  const path = chunk.match(/^<Route\s+path="([^"]+)"/)?.[1];
  return path && PORTALS.test(path) ? [{ path, chunk }] : [];
});

describe("Camp-Parent and the other portals", () => {
  it("finds routes under every portal", () => {
    for (const portal of ["admin", "superadmin", "finance", "hostel", "transport", "teacher", "student"]) {
      expect(routes.some((r) => r.path === `/${portal}` || r.path.startsWith(`/${portal}/`)), portal).toBe(true);
    }
  });

  it.each(routes.map((r) => [r.path, r.chunk]))("%s turns a parent away", (_path, chunk) => {
    const key = chunk.match(/requiredPermission="([^"]+)"/)?.[1] as PermissionKey | undefined;
    if (key) return expect(hasPermission("parent", key)).toBe(false);
    const lmsOnly = /<ProtectedRoute\b/.test(chunk) && !/allowCampus/.test(chunk);
    const redirect = /element=\{\s*<Navigate\b/.test(chunk);
    expect(lmsOnly || redirect, chunk.slice(0, 300)).toBe(true);
  });
});
