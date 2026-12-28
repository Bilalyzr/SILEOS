import * as React from "react"
import { Navigate } from "react-router-dom"
import { useAuthStore } from "@/store/auth"

/** `/parent` is the LMS guardian page. A Camp-Parent who lands there belongs on the campus portal. */
export function ParentEntry({ children }: { children: React.ReactNode }) {
  const role = useAuthStore((s) => s.user?.role)
  if (role === "camp_parent") return <Navigate to="/parent/dashboard" replace />
  return <>{children}</>
}
