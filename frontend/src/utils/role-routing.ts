/**
 * Centralised role → landing-route logic.
 *
 * Every role check in the app keys off `user.role`, and the value can drift
 * (casing/whitespace from imports or manual SQL). Normalising in one place
 * keeps the post-login redirect, the header "Dashboard" link, and the route
 * guards in agreement so an admin always reaches the admin dashboard.
 */

export type AppRole = string | null | undefined

/** Lower-case + trim a role string for safe comparison. */
export const normalizeRole = (role: AppRole): string =>
  (role ?? '').toString().trim().toLowerCase()

/**
 * Route-role hierarchy. Keep this deliberately narrow: SuperAdmin inherits
 * the admin control plane, while Admin may use instructor authoring screens
 * to manage content. Viewing a student, company, or SPOC workspace must use
 * the audited impersonation flow instead of silently borrowing that role.
 */
export const roleSatisfies = (currentRole: AppRole, requiredRole: AppRole): boolean => {
  const current = normalizeRole(currentRole)
  const required = normalizeRole(requiredRole)
  if (!current || !required) return false
  if (current === required) return true
  if (current === 'superadmin') return required === 'admin'
  if (current === 'admin') return required === 'instructor'
  // CompanyManager is a company-scoped manager that works inside the company
  // portal; without this rule its post-login redirect to /company/dashboard
  // (ROLE_HOME) hit the guard's requiredRole='company' and 403'd.
  if (current === 'company_manager') return required === 'company'
  return false
}

/** Role → its dashboard landing route. */
const ROLE_HOME: Record<string, string> = {
  superadmin: '/superadmin/dashboard',
  admin: '/admin/dashboard',
  instructor: '/instructor/dashboard',
  company: '/company/dashboard',
  company_manager: '/company/dashboard',
  spoc: '/spoc/dashboard',
  // Campus platform superadmin: lives in Campus only, signs in at /campus/login,
  // and is the only account that may create institutions.
  camp_superadmin: '/superadmin/dashboard',
  // Camp-Teacher, Camp-Parent and Camp-Student: Campus-only accounts, never the LMS dashboards.
  camp_admin: '/executive/dashboard',
  camp_teacher: '/teacher/dashboard',
  camp_parent: '/institutions',
  camp_student: '/student/dashboard',
  camp_finance: '/finance/dashboard',
  camp_warden: '/hostel/dashboard',
  camp_transport: '/institutions',
  camp_manager: '/transport/dashboard',
}

/**
 * Dashboard landing path for a role. Students — and any unknown role — land on
 * the student dashboard (`/dashboard`).
 */
export const roleHomePath = (role: AppRole): string =>
  ROLE_HOME[normalizeRole(role)] ?? '/dashboard'

/** True for roles that have their own dashboard (i.e. NOT a student). */
export const isNonStudentRole = (role: AppRole): boolean =>
  normalizeRole(role) in ROLE_HOME
