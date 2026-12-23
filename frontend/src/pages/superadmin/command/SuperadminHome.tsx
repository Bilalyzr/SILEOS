/**
 * /superadmin and /superadmin/dashboard. A Campus account gets the Campus command dashboard (403 without the Superadmin's
 * permission); any other account keeps the LMS page and its own role guard.
 */
import * as React from "react";
import { RbacProtectedRoute } from "@/auth/rbac/ProtectedRoute";
import { useAuthStore } from "@/store/auth";
import { isCampOnlyRole } from "@/utils/camp-roles";
import { CommandDashboard } from "./CommandDashboard";

export function SuperadminHome({ lms }: { lms: React.ReactNode }) {
  const role = useAuthStore((s) => s.user?.role);
  if (!isCampOnlyRole(role)) return <>{lms}</>;
  return <RbacProtectedRoute requiredPermission="administration.plan.manage"><CommandDashboard /></RbacProtectedRoute>;
}
