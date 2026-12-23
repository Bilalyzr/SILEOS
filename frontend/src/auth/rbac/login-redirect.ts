/**
 * Post-sign-in landing resolution for the seven Campus accounts.
 *
 * Used by the campus login flow instead of the hardcoded "/institutions":
 * Each account goes to its own dashboard: the Superadmin to the command dashboard, the Admin to the executive one
 * (/admin/dashboard is the LMS area and refuses camp accounts). See CAMPUS_LANDING_ROUTE in usePermission.ts.
 */
import { CAMPUS_LANDING_ROUTE } from "./usePermission";
import { normalizeCampusRole } from "@/config/roles";

export const resolveLandingRoute = (role?: string | null): string =>
  CAMPUS_LANDING_ROUTE[normalizeCampusRole(role)] ?? "/institutions";
