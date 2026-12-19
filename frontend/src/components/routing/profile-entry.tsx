import * as React from "react";
import { Navigate } from "react-router-dom";
import { AutoRoleLayout } from "@/components/dashboard/RoleLayouts";
import { useAuthStore } from "@/store/auth";
import { profileRouteFor } from "@/utils/camp-roles";

/** `/profile`: a Camp-Teacher is sent to their own profile page; everyone else gets the shared account page. */
export function ProfileEntry({ children }: { children: React.ReactNode }) {
  const role = useAuthStore((s) => s.user?.role);
  const own = profileRouteFor(role);
  if (own !== "/profile") return <Navigate to={own} replace />;
  return <AutoRoleLayout>{children}</AutoRoleLayout>;
}
