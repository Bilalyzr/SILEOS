/**
 * /superadmin and /superadmin/dashboard. A Campus account gets the SILEOS subscription dashboard (403 without the
 * platform owner's permission); any other account keeps the LMS page and its own role guard.
 */
import * as React from "react";
import { useAuthStore } from "@/store/auth";
import { isCampOnlyRole } from "@/utils/camp-roles";
import { SubscriptionDashboard } from "@/pages/superadmin/subscription/SubscriptionDashboard";

export function SuperadminHome({ lms }: { lms: React.ReactNode }) {
  const role = useAuthStore((s) => s.user?.role);
  if (!isCampOnlyRole(role)) return <>{lms}</>;
  return <SubscriptionDashboard />;
}
