/**
 * RBAC hook: the single permission check every component consumes.
 *
 * Reads the signed-in user's role from the auth store, normalizes it onto one
 * of the seven Campus role keys (config/roles.ts) and answers permission
 * questions from the Phase 1 matrix (config/permissions.ts).
 */
import { useSyncExternalStore } from "react";
import { useAuthStore } from "@/store/auth";
import {
  DEFAULT_LANDING_ROUTE,
  normalizeCampusRole,
  type CampusRoleKey,
} from "@/config/roles";
import {
  hasAnyPermission,
  hasHierarchicalPermission,
  isModuleEnabled,
  permissionsVersion,
  subscribePermissions,
  type PermissionKey,
} from "@/config/permissions";

/**
 * The route a Campus account lands on after sign-in. Divergence from
 * DEFAULT_LANDING_ROUTE on purpose: `/admin/dashboard` is the LMS admin area
 * and refuses camp accounts, so the Campus superadmin/admin work from the
 * campus executive workspace at /institutions.
 */
export const CAMPUS_LANDING_ROUTE: Record<CampusRoleKey, string> = {
  ...DEFAULT_LANDING_ROUTE,
  superadmin: "/institutions", // creates campuses, which only the /institutions page offers
  admin: "/executive/dashboard",
};

export interface UsePermissionResult {
  /** The normalized Campus role key (one of the seven accounts). */
  role: CampusRoleKey;
  /** Holds this exact permission key. */
  can: (permission: PermissionKey) => boolean;
  /** Holds at least one of the keys. */
  canAny: (permissions: readonly PermissionKey[]) => boolean;
  /** Where this account lands after sign-in. */
  getDefaultRoute: () => string;
}

/** Re-renders the caller when the saved role limits arrive or change. */
export const usePermissionsVersion = (): number =>
  useSyncExternalStore(subscribePermissions, permissionsVersion, permissionsVersion);

/** False when the Superadmin has switched this module off for the signed-in account's campus. */
export function useModuleEnabled(module: string): boolean {
  usePermissionsVersion();
  const role = useAuthStore((s) => normalizeCampusRole(s.user?.role));
  return isModuleEnabled(role, module);
}

export function usePermission(): UsePermissionResult {
  const role = useAuthStore((s) => normalizeCampusRole(s.user?.role));
  usePermissionsVersion();

  return {
    role,
    // Hierarchical: "module", "module.page" and "module.page.action" all resolve.
    can: (permission) => hasHierarchicalPermission(role, permission),
    canAny: (permissions) => hasAnyPermission(role, permissions),
    getDefaultRoute: () => CAMPUS_LANDING_ROUTE[role] ?? "/institutions",
  };
}

/** Landing resolution for raw role strings lives in ./login-redirect.ts. */
