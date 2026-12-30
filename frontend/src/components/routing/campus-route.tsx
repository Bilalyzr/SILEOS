import * as React from "react"
import { Navigate, useLocation } from "react-router-dom"
import { useAuth } from "@/hooks/use-auth"
import { roleHomePath, normalizeRole } from "@/utils/role-routing"
import { isCampOnlyRole } from "@/utils/camp-roles"
import { InfinityTrace } from "@/components/loading/InfinityTrace"
import { SubscriptionSuspended } from "@/components/routing/SubscriptionSuspended"
import { useSubscriptionLock } from "@/store/subscription-lock"
import { prefetchCampusWorkspaces } from "@/components/routing/prefetch-campus"

/**
 * Guard for every Campus workspace route (/institutions/*).
 *
 * Campus has its own sign-in (/campus/login) and its own administrators
 * (`camp_superadmin`, plus the camp_admin/teacher/parent/student accounts).
 * LMS admin/superadmin are sent back to their own dashboard, so the two
 * products never share an administrator or bounce into each other.
 */
export const CampusRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading, hasResolvedAuth, user } = useAuth()
  const location = useLocation()
  const isCampUser = isAuthenticated && isCampOnlyRole(user?.role)
  const suspended = useSubscriptionLock((s) => s.suspended)

  // Signed-in campus session: warm every workspace chunk during idle so page
  // switches never wait on a cold chunk fetch (perceived-speed phase).
  React.useEffect(() => {
    if (isCampUser) prefetchCampusWorkspaces()
  }, [isCampUser])

  if (isLoading || !hasResolvedAuth) {
    return <InfinityTrace label="Checking your session" fullscreen />
  }
  if (!isAuthenticated) {
    return <Navigate to={`/login/campus?returnUrl=${encodeURIComponent(location.pathname + location.search)}`} state={{ from: location }} replace />
  }
  // Campus is for Campus accounts only (roles doc §8.3, decision R6).
  // Everyone else goes to their own home, LMS or otherwise.
  const role = normalizeRole(user?.role)
  if (!isCampOnlyRole(user?.role)) {
    return <Navigate to={roleHomePath(role)} replace />
  }
  if (suspended && user?.role !== "camp_superadmin") {
    return <SubscriptionSuspended />
  }
  return <>{children}</>
}
