import * as React from "react"
import { Navigate } from "react-router-dom"
import { useAuthStore } from "@/store/auth"
import { resolveLandingRoute } from "@/auth/rbac/login-redirect"

/**
 * The old all-in-one campus page (/institutions, /institutions/:id/*) still
 * serves the Superadmin and Admin. Finance, Hostel, Transport, Teacher,
 * Student and Camp-Parent accounts have dedicated dashboards, so one who
 * reaches the old page (a saved link, a stored sign-in target, a bookmark,
 * the old /overview address) is sent to their own dashboard instead.
 */
const OWN_HOME_ROLES = new Set([
  "camp_finance", "finance", "camp_warden", "warden", "hostel",
  "camp_manager", "manager", "camp_transport", "transport",
  "camp_teacher", "teacher", "camp_student", "student", "camp_parent",
])
const isOwnHomeRole = (role?: string | null) => OWN_HOME_ROLES.has((role ?? "").toString().trim().toLowerCase())

const isCampusAdmin = (role?: string | null) => ["camp_admin", "admin"].includes((role ?? "").toString().trim().toLowerCase())

/**
 * `adminToDashboard` is for the bare /institutions page: a Campus admin has the executive dashboard, so they are sent there.
 * The Superadmin keeps /institutions (it is where campuses are created and picked), and deep links under /institutions/:id keep working.
 */
export const LegacyCampusRedirect: React.FC<{ children: React.ReactNode; adminToDashboard?: boolean }> = ({ children, adminToDashboard = false }) => {
  const role = useAuthStore((s) => s.user?.role)
  if (isOwnHomeRole(role) || (adminToDashboard && isCampusAdmin(role))) return <Navigate to={resolveLandingRoute(role)} replace />
  return <>{children}</>
}

/** /overview: wherever this account's own home is. */
export const OwnHomeRedirect: React.FC = () => {
  const role = useAuthStore((s) => s.user?.role)
  return <Navigate to={resolveLandingRoute(role)} replace />
}
