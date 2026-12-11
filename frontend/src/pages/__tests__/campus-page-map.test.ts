import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { sectionsForRole } from "../institutions";

/**
 * docs/CAMPUS_OS_PAGE_MAP.md is generated from sectionsForRole, the same function that
 * builds the tab bar and the sidebar, so the document cannot drift from the app.
 * Regenerate with:  UPDATE_PAGE_MAP=1 npx vitest run src/pages/__tests__/campus-page-map.test.ts
 */
const ROLES = ["owner", "admin", "teacher", "parent", "student", "finance", "warden", "transport", "manager"];
const FILE = resolve(__dirname, "../../../../docs/CAMPUS_OS_PAGE_MAP.md");

function table() {
  const labels = new Map<string, string>();
  for (const role of ROLES) for (const s of sectionsForRole(role)) if (!labels.has(s.key)) labels.set(s.key, s.label);
  const rows = [...labels].map(([key, label]) => {
    const cells = ROLES.map((role) => (sectionsForRole(role).some((s) => s.key === key) ? "V" : "H"));
    return `| \`${key}\` | ${label} | ${cells.join(" | ")} |`;
  });
  return [
    `| Page (URL tail) | Label | ${ROLES.join(" | ")} |`,
    `|---|---|${ROLES.map(() => "---").join("|")}|`,
    ...rows,
  ].join("\n");
}

const START = "<!-- page-map:start -->";
const END = "<!-- page-map:end -->";

describe("Campus page map", () => {
  it("gives every role at least the overview and no page twice", () => {
    for (const role of ROLES) {
      const keys = sectionsForRole(role).map((s) => s.key);
      expect(keys, role).toContain("overview");
      expect(new Set(keys).size, role).toBe(keys.length);
    }
  });

  it.skipIf(!existsSync(resolve(__dirname, "../../../../docs")))("matches docs/CAMPUS_OS_PAGE_MAP.md", () => {
    const current = existsSync(FILE) ? readFileSync(FILE, "utf8") : "";
    const generated = `${START}\n${table()}\n${END}`;
    if (process.env.UPDATE_PAGE_MAP) {
      const head = current.includes(START)
        ? current.slice(0, current.indexOf(START))
        : [
            "# Campus OS page map",
            "",
            "Generated from `sectionsForRole` in `frontend/src/pages/institutions.tsx` (the function behind the tab bar and the sidebar). Do not edit the table by hand: run `UPDATE_PAGE_MAP=1 npx vitest run src/pages/__tests__/campus-page-map.test.ts` in `frontend`, and a test fails whenever the table and the app disagree.",
            "",
            "**V** = in the sidebar and the tab bar, and it opens. **H** = not offered to that role: typing the URL shows \"This section isn’t available\" and sends no data requests (checked for every H cell in `institutions-hidden.test.tsx`).",
            "",
            "The Campus superadmin acts as owner in every campus, so its column is the owner column. A page that is V still limits what each role sees inside it; see `CAMPUS_OS_ROLES_AND_PAGES.md` for that and `backend/app/services/campus_permissions.py` for the server rules, which are the real enforcement.",
            "",
          ].join("\n");
      const tail = current.includes(END) ? current.slice(current.indexOf(END) + END.length) : "\n";
      writeFileSync(FILE, `${head}${generated}${tail}`);
      return;
    }
    expect(current, "docs/CAMPUS_OS_PAGE_MAP.md is out of date: run with UPDATE_PAGE_MAP=1").toContain(generated);
  });
});
