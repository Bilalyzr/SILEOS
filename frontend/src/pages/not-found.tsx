import { useNavigate } from "react-router-dom";
import { usePermission } from "@/auth/rbac/usePermission";
import { NotFoundPage as SileosNotFound } from "@/pages/status";
import { useAuthStore } from "@/store/auth";

/**
 * Campus OS 404 (the router's catch-all). "My Dashboard" is the account's own landing route
 * for each of the seven roles, never a legacy page; signed-out visitors are sent to /login.
 */
export const NotFoundPage = () => {
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((s) => !!s.user);
  const { getDefaultRoute } = usePermission();
  return <SileosNotFound homeRoute={getDefaultRoute()} isAuthenticated={isAuthenticated} onNavigate={(href) => navigate(href)} />;
};
