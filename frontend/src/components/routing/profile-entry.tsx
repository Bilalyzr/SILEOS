import * as React from "react";
import { Navigate } from "react-router-dom";
import { AutoRoleLayout } from "@/components/dashboard/RoleLayouts";
import { useAuthStore } from "@/store/auth";
import { profileRouteFor } from "@/utils/camp-roles";

const AdminProfilePage = React.lazy(() => import("@/pages/admin/AdminProfilePage"));
const ADMIN_ROLES = ["camp_admin", "camp_superadmin"];

/**
 * `/profile`: a Camp-Teacher is sent to their own profile page, a Campus admin or Superadmin gets the campus admin profile
 * right here (no redirect), and everyone else gets the shared account page.
 */
export function ProfileEntry({ children }: { children: React.ReactNode }) {
  const role = useAuthStore((s) => s.user?.role);
  const own = profileRouteFor(role);
  if (own !== "/profile") return <Navigate to={own} replace />;
  if (ADMIN_ROLES.includes((role ?? "").toString().trim().toLowerCase())) {
    return <React.Suspense fallback={null}><AdminProfilePage /></React.Suspense>;
  }
  return <AutoRoleLayout>{children}</AutoRoleLayout>;
}
