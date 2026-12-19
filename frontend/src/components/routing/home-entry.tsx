import * as React from "react";
import { Navigate } from "react-router-dom";
import { useAuthStore } from "@/store/auth";
import { resolveLandingRoute } from "@/auth/rbac/login-redirect";

const isCampTeacher = (role?: string | null) => (role ?? "").toString().trim().toLowerCase() === "camp_teacher";

/** `/`: a signed-in Camp-Teacher goes straight to their dashboard; everyone else sees the public home page. */
export function HomeEntry({ children }: { children: React.ReactNode }) {
  const role = useAuthStore((s) => s.user?.role);
  if (isCampTeacher(role)) return <Navigate to={resolveLandingRoute(role)} replace />;
  return <>{children}</>;
}
