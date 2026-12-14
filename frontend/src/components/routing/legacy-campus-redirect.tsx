import * as React from "react"
import { Navigate } from "react-router-dom"
import { useAuthStore } from "@/store/auth"
import { normalizeCampusRole } from "@/config/roles"
import { resolveLandingRoute } from "@/auth/rbac/login-redirect"

/**
 * The old all-in-one campus page (/institutions, /institutions/:id/*) still
 * serves the Superadmin and Admin. The Hostel Warden has a dedicated
 * workspace under /hostel/*, so a warden who reaches the old page (a saved
 * link, a stored sign-in target, an old bookmark) is sent there instead.
 */
export const LegacyCampusRedirect: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const role = useAuthStore((s) => s.user?.role)
  if (normalizeCampusRole(role) === "hostel") return <Navigate to="/hostel/dashboard" replace />
  return <>{children}</>
}

/** /overview: wherever this account's own home is. */
export const OwnHomeRedirect: React.FC = () => {
  const role = useAuthStore((s) => s.user?.role)
  return <Navigate to={resolveLandingRoute(role)} replace />
}
