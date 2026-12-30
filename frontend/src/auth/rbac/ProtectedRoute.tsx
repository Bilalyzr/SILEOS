/**
 * Permission route guard: blocks direct URL entry without the required
 * permission and renders the 403 screen (AccessDenied) instead.
 *
 * Wraps Campus workspace routes. Auth handling mirrors the existing
 * ProtectedRoute (components/routing/protected-route.tsx): wait for session
 * resolution, then bounce unauthenticated users to /campus/login.
 */
import * as React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuthStore } from "@/store/auth";
import { InfinityTrace } from "@/components/loading/InfinityTrace";
import { isCampOnlyRole } from "@/utils/camp-roles";
import { roleHomePath } from "@/utils/role-routing";
import type { PermissionKey } from "@/config/permissions";
import { AccessDenied } from "./AccessDenied";
import { usePermission } from "./usePermission";

interface RbacProtectedRouteProps {
  children: React.ReactNode;
  /** The permission key this route requires. */
  requiredPermission: PermissionKey;
  /** Custom denial UI instead of the 403 screen. */
  fallback?: React.ReactNode;
}

/** Personal workspaces: their pages read the signed-in person's own records, so only that role can use them. */
const PERSONAL: Record<string, string> = { student: "camp_student", teacher: "camp_teacher" };

export function RbacProtectedRoute({
  children,
  requiredPermission,
  fallback,
}: RbacProtectedRouteProps) {
  const { isAuthenticated, isLoading, hasResolvedAuth, user } = useAuthStore();
  const { can } = usePermission();
  const location = useLocation();

  if (isLoading || !hasResolvedAuth) {
    return <InfinityTrace label="Checking your session" fullscreen />;
  }

  if (!isAuthenticated) {
    return <Navigate to={`/login/campus?returnUrl=${encodeURIComponent(location.pathname + location.search)}`} state={{ from: location }} replace />;
  }

  // Only the seven Campus accounts enter Campus workspaces. A signed-in LMS
  // account (admin/instructor/student/company…) goes back to its own dashboard.
  if (!isCampOnlyRole(user?.role)) {
    return <Navigate to={roleHomePath(user?.role)} replace />;
  }

  const owner = PERSONAL[location.pathname.split("/")[1]];
  if (owner && user?.role !== owner) {
    return <Navigate to={roleHomePath(user?.role)} replace />;
  }

  if (!can(requiredPermission)) {
    return (
      fallback ?? (
        <AccessDenied
          permission={requiredPermission}
          message="Your role does not have access to this workspace."
        />
      )
    );
  }

  return <>{children}</>;
}
