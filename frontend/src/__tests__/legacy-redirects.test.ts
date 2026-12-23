/**
 * Legacy URL redirects (Campus OS RBAC QA). Reads App.tsx: every legacy path that
 * redirects must point at a route that exists, so no redirect lands on a 404.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const app = readFileSync(resolve(__dirname, "../App.tsx"), "utf8");

// <Route path="/a" element={<Navigate to="/b" replace />} />
const redirects = [...app.matchAll(/<Route\s+path="([^"]+)"\s+element=\{<Navigate to="([^"]+)"/g)].map((m) => ({
  from: m[1],
  to: m[2],
}));

const routePaths = new Set([...app.matchAll(/path="([^"]+)"/g)].map((m) => m[1]));

/** A target exists when a route has that exact path, or a parameterised one matches it. */
function targetExists(to: string): boolean {
  to = to.split("?")[0]; // a query (e.g. ?tab=roles) does not change which route matches
  if (routePaths.has(to)) return true;
  return [...routePaths].some((pattern) => {
    if (!pattern.includes(":")) return false;
    const re = new RegExp("^" + pattern.replace(/:[A-Za-z]+\??/g, "[^/]+").replace(/\*$/, ".*") + "$");
    return re.test(to);
  });
}

describe("legacy redirects", () => {
  it("the legacy redirects are present", () => {
    const froms = redirects.map((r) => r.from);
    for (const path of ["/services/finance", "/services/hostel", "/services/transport", "/people/people", "/academics/academics"]) {
      expect(froms, path).toContain(path);
    }
  });

  it.each(redirects.map((r) => [r.from, r.to]))("%s redirects to an existing page (%s)", (_from, to) => {
    expect(targetExists(to), `${to} has no route`).toBe(true);
  });
});
