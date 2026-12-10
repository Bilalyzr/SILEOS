/**
 * Post-sign-in landing resolution for the seven Campus accounts.
 *
 * Used by the campus login flow instead of the hardcoded "/institutions":
 * Finance/Hostel/Manager/Teacher/Student go straight to their dedicated
 * dashboards; the Superadmin and Admin work from the campus executive
 * workspace at /institutions (their spec'd /admin/dashboard is the LMS area
 * and refuses camp accounts — see CAMPUS_LANDING_ROUTE in usePermission.ts).
 */
import { CAMPUS_LANDING_ROUTE } from "./usePermission";
import { normalizeCampusRole } from "@/config/roles";

export const resolveLandingRoute = (role?: string | null): string =>
  CAMPUS_LANDING_ROUTE[normalizeCampusRole(role)] ?? "/institutions";
