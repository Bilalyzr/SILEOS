import { Navigate } from "react-router-dom";
import { usePermission } from "@/auth/rbac/usePermission";
import { MySubscription } from "./MySubscription";

/** The Superadmin edits subscriptions on their own page; the campus admin only reads theirs. */
export function PlanUsageRoute() {
  return usePermission().role === "superadmin" ? <Navigate to="/superadmin/subscriptions" replace /> : <MySubscription />;
}
