/** Turns a role's default permission keys into matrix rows, and applies a toggle to the switched-off set. */
import { CAMPUS_MODULES, ROLE_PERMISSIONS } from "@/config/permissions";
import type { CampusRoleKey } from "@/config/roles";

export const COLUMNS = ["view", "create", "edit", "approve", "delete", "export"] as const;

export interface GridRow { page: string; actions: string[] }
export interface GridGroup { module: string; rows: GridRow[] }

export const keyOf = (page: string, action: string) => `${page}.${action}`;
export const title = (text: string) => text.replace(/[._]/g, " ").replace(/^\w/, (c) => c.toUpperCase());

/** Only what the role has by default: limits can take away, never grant. */
export function gridFor(role: CampusRoleKey): GridGroup[] {
  return CAMPUS_MODULES.map((module) => {
    const pages = new Map<string, string[]>();
    for (const key of ROLE_PERMISSIONS[role]) {
      const [m, page, action] = key.split(".");
      if (m !== module) continue;
      const id = `${m}.${page}`;
      pages.set(id, [...(pages.get(id) ?? []), action]);
    }
    return { module, rows: [...pages].map(([page, actions]) => ({ page, actions })) };
  }).filter((group) => group.rows.length > 0);
}

/** Switching "view" off switches off the whole page; switching anything on brings "view" back. */
export function toggle(off: ReadonlySet<string>, row: GridRow, action: string, on: boolean): Set<string> {
  const next = new Set(off);
  if (on) {
    next.delete(keyOf(row.page, action));
    next.delete(keyOf(row.page, "view"));
  } else {
    for (const each of action === "view" ? row.actions : [action]) next.add(keyOf(row.page, each));
  }
  return next;
}
