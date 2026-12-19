import * as React from "react";
import { Navigate } from "react-router-dom";
import { useAuthStore } from "@/store/auth";

/** A Camp-Teacher who opens an admin-workspace address is sent to their own matching page; others see the page. */
export function TeacherRedirect({ to, children }: { to: string; children: React.ReactNode }) {
  const role = (useAuthStore((s) => s.user?.role) ?? "").toString().trim().toLowerCase();
  if (role === "camp_teacher") return <Navigate to={to} replace />;
  return <>{children}</>;
}
