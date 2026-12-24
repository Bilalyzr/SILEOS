/** /admin/dashboard: the campus admin's executive dashboard; any other account keeps the LMS page and its guard. */
import * as React from "react";
import { Navigate } from "react-router-dom";
import { useAuthStore } from "@/store/auth";

export function AdminHome({ lms, campus }: { lms: React.ReactNode; campus: React.ReactNode }) {
  const role = useAuthStore((s) => s.user?.role);
  if (role === "camp_superadmin") return <Navigate to="/superadmin/dashboard" replace />;
  if (role === "camp_admin") return <>{campus}</>;
  return <>{lms}</>;
}
