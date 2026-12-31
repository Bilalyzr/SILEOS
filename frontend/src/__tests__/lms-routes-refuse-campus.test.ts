import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Campus accounts (camp_*) belong in /institutions. Every private LMS page is wrapped
 * in ProtectedRoute, which sends them there; only Profile and Settings opt back in,
 * plus the document preview, which campus administrators share.
 * This reads App.tsx so a new LMS page added without the wrapper fails here.
 */
const source = readFileSync(resolve(__dirname, "../App.tsx"), "utf8");

// The pages roles doc 5.4 lists as reachable by Campus accounts before phase 1 (checked one by one).
const LMS_PAGES = [
  "/my-courses", "/wishlist", "/checkout", "/checkout/:courseId", "/profile", "/settings", "/business-services",
  "/school", "/math-pilot", "/learn-with-sasha", "/coding", "/leaderboard", "/games/:id/play", "/exam-papers",
  "/my-grades", "/my-plan", "/my-mastery", "/my-library", "/my-3d-models", "/courses/:id/learn", "/quiz/:quizId",
  "/certificates/:courseId", "/recordings/:classId", "/parent", "/dashboard/messages", "/dashboard/my-vouchers",
  "/dashboard/my-internships", "/communication-preferences",
];

/** The element expression of the `<Route path="…">` that declares `path`. */
function elementOf(path: string): string {
  const start = source.indexOf(`path="${path}"`);
  expect(start, `${path} has no route in App.tsx`).toBeGreaterThan(-1);
  const rest = source.slice(start);
  const next = rest.search(/<Route[\s>]/);
  const end = next > 0 ? next : rest.length;
  return rest.slice(0, end);
}

describe("LMS pages and Campus accounts", () => {
  it.each(LMS_PAGES)("%s is behind ProtectedRoute", (path) => {
    const element = elementOf(path);
    expect(element).toMatch(/<ProtectedRoute\b/);
  });

  it("only Profile, Settings and the document preview let Campus accounts in", () => {
    const allowed = [...source.matchAll(/<ProtectedRoute allowCampus>/g)].length;
    expect(allowed).toBe(3);
    expect(elementOf("/design-system/documents")).toMatch(/<ProtectedRoute allowCampus>/);
    expect(elementOf("/profile")).toMatch(/<ProtectedRoute allowCampus>/);
    expect(elementOf("/settings")).toMatch(/<ProtectedRoute allowCampus>/);
    for (const path of LMS_PAGES.filter((p) => p !== "/profile" && p !== "/settings")) {
      expect(elementOf(path), path).not.toMatch(/allowCampus/);
    }
  });
});
