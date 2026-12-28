/**
 * Campus-only roles. Camp-Admin, Camp-Teacher, Camp-Parent and Camp-Student are
 * separate account roles (`camp_admin`, `camp_teacher`, `camp_parent`,
 * `camp_student`) so Campus sign-ins never collide with the LMS Teacher
 * (instructor) and Student roles. `camp_superadmin` runs the platform side of
 * Campus and is the only account that may create institutions.
 */
export const CAMP_ONLY_ROLES = [
  "camp_superadmin",
  "camp_admin",
  "camp_teacher",
  "camp_student",
  "camp_parent",
  "camp_finance",
  "camp_warden",
  "camp_transport",
  "camp_manager",
] as const

export const isCampOnlyRole = (role?: string | null): boolean =>
  CAMP_ONLY_ROLES.includes(((role ?? "").toString().trim().toLowerCase()) as (typeof CAMP_ONLY_ROLES)[number])

const OWN_PROFILE: Record<string, string> = { camp_teacher: "/teacher/profile", camp_parent: "/parent/profile" }

/** Where a signed-in account's own profile lives. Camp-Teachers and Camp-Parents have dedicated pages; everyone else the shared one. */
export const profileRouteFor = (role?: string | null): string =>
  OWN_PROFILE[(role ?? "").toString().trim().toLowerCase()] ?? "/profile"

/** Label for an institution membership role as shown inside Campus. */
export const campRoleLabel = (role?: string | null): string => {
  switch ((role ?? "").toString().trim().toLowerCase()) {
    case "teacher":
    case "camp_teacher":
      return "Camp-Teacher"
    case "student":
    case "camp_student":
      return "Camp-Student"
    case "parent":
    case "camp_parent":
      return "Camp-Parent"
    case "admin":
    case "camp_admin":
      return "Camp-Admin"
    case "finance":
    case "camp_finance":
      return "Camp-Finance"
    case "warden":
    case "camp_warden":
      return "Camp-Warden"
    case "transport":
    case "camp_transport":
      return "Camp-Transport"
    case "manager":
    case "camp_manager":
      return "Camp-Manager"
    case "owner":
      return "Owner"
    case "camp_superadmin":
      return "Campus Superadmin"
    default:
      return role ? role.charAt(0).toUpperCase() + role.slice(1) : ""
  }
}
