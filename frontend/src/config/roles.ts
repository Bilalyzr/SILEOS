/**
 * Centralized Campus OS role configuration (Phase 1 — RBAC matrix foundation).
 *
 * The eight login accounts and their canonical keys. Backend role strings vary
 * slightly across endpoints and history (camp_ prefixes, the legacy
 * `campus_admin`, and the hostel duty role being called `warden`), so
 * `normalizeCampusRole()` maps anything the API returns onto exactly one of
 * these keys. Display labels and the default landing route per role live here
 * too, so sign-in redirect logic has one source of truth.
 *
 * NOTE (Phase 1): DEFAULT_LANDING_ROUTE encodes the dedicated per-role
 * dashboards the workspaces are being rebuilt around. The live router still
 * lands Campus accounts on /institutions (see utils/role-routing.ts); switching
 * sign-in over to these routes is a later phase and must be done together with
 * the workspace routes.
 */

/** The eight login accounts, by canonical key. */
export type CampusRoleKey =
  | 'superadmin'
  | 'admin'
  | 'camp_teacher'
  | 'camp_student'
  | 'finance'
  | 'hostel'
  | 'manager'
  | 'parent';

export const CAMPUS_ROLES: readonly CampusRoleKey[] = [
  'superadmin',
  'admin',
  'camp_teacher',
  'camp_student',
  'finance',
  'hostel',
  'manager',
  'parent',
] as const;

/** Display labels for headers, chips and the account switcher. */
export const CAMPUS_ROLE_LABELS: Record<CampusRoleKey, string> = {
  superadmin: 'Super Admin',
  admin: 'Camp-Admin (Owner)',
  camp_teacher: 'Camp-Teacher',
  camp_student: 'Camp-Student',
  finance: 'Finance Manager',
  hostel: 'Hostel Warden',
  manager: 'Transport Manager',
  parent: 'Camp-Parent',
};

/**
 * Dedicated landing route per role. Campus workspaces are institution-scoped;
 * the `:institutionId` placeholder is resolved at sign-in (or by the first
 * institution the account belongs to).
 */
export const DEFAULT_LANDING_ROUTE: Record<CampusRoleKey, string> = {
  superadmin: '/admin/dashboard',
  admin: '/admin/dashboard',
  camp_teacher: '/teacher/dashboard',
  camp_student: '/student/dashboard',
  finance: '/finance/dashboard',
  hostel: '/hostel/dashboard',
  manager: '/transport/dashboard',
  parent: '/parent/dashboard',
};

const ALIAS_TO_ROLE: Record<string, CampusRoleKey> = {
  camp_superadmin: 'superadmin',
  campus_admin: 'superadmin',
  // Every spelling of the Superadmin, the bare `superadmin` included (Phase SA1). Mirrors backend
  // app/core/governance_roles.py. Separators and case are folded first, so CAMP-SUPERADMIN matches.
  superadmin: 'superadmin',
  super_admin: 'superadmin',
  camp_super_admin: 'superadmin',
  campus_superadmin: 'superadmin',
  camp_admin_owner: 'admin',
  camp_admin: 'admin',
  admin: 'admin',
  owner: 'admin',
  camp_parent: 'parent',
  parent: 'parent',
  guardian: 'parent',
  camp_guardian: 'parent',
  camp_teacher: 'camp_teacher',
  teacher: 'camp_teacher',
  camp_student: 'camp_student',
  student: 'camp_student',
  camp_finance: 'finance',
  finance: 'finance',
  camp_warden: 'hostel',
  warden: 'hostel',
  hostel: 'hostel',
  camp_manager: 'manager',
  manager: 'manager',
  // Phase T1: the walkthrough fleet account and membership role both spell
  // transport differently from camp_manager — they are the SAME account tier
  // (Transport Manager) and must normalize identically for RBAC, the landing
  // redirect (/transport/dashboard) and sidebar selection.
  camp_transport: 'manager',
  transport: 'manager',
};

/**
 * Normalize any backend/auth role string onto one of the eight canonical keys.
 * Case- and whitespace-tolerant. Falls back to `camp_student` — the app's
 * existing convention for unknown roles (see utils/role-routing.ts).
 */
export const normalizeCampusRole = (role?: string | null): CampusRoleKey => {
  // CAMP-ADMIN, Camp Admin and camp-admin all mean camp_admin.
  const raw = (role ?? '').toString().trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (raw in ALIAS_TO_ROLE) return ALIAS_TO_ROLE[raw];
  // Tolerate prefixed variants (e.g. "camp_finance " or "Campus_Admin")
  const stripped = raw.replace(/^camp_/, '');
  return ALIAS_TO_ROLE[stripped] ?? 'camp_student';
};

export const isCampusRole = (role?: string | null): boolean =>
  CAMPUS_ROLES.includes(normalizeCampusRole(role));

/** Landing route for any backend role string, normalized first. */
export const landingRouteFor = (role?: string | null): string =>
  DEFAULT_LANDING_ROUTE[normalizeCampusRole(role)];
