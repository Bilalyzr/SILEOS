import * as React from "react";
import { Navigate } from "react-router-dom";
import { useAuthStore } from "@/store/auth";
import { resolveLandingRoute } from "@/auth/rbac/login-redirect";

const GOES_STRAIGHT_HOME = ["camp_teacher", "camp_superadmin", "camp_parent"];

/** `/`: a signed-in Camp-Teacher, Camp-Parent or Superadmin goes straight to their dashboard; everyone else sees the public home page. */
export function HomeEntry({ children }: { children: React.ReactNode }) {
  const role = useAuthStore((s) => s.user?.role);
  if (GOES_STRAIGHT_HOME.includes((role ?? "").toString().trim().toLowerCase())) return <Navigate to={resolveLandingRoute(role)} replace />;
  return <>{children}</>;
}
