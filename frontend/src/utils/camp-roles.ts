/**
 * Campus-only roles. Camp-Admin, Camp-Teacher and Camp-Student are separate account roles
 * (`camp_admin`, `camp_teacher`, `camp_student`) so Campus sign-ins never collide with the
 * LMS Teacher (instructor) and Student roles. `campus_admin` runs the platform
 * side of Campus.
 */
export const CAMP_ONLY_ROLES = ["campus_admin", "camp_admin", "camp_teacher", "camp_student"] as const

export const isCampOnlyRole = (role?: string | null): boolean =>
  CAMP_ONLY_ROLES.includes(((role ?? "").toString().trim().toLowerCase()) as (typeof CAMP_ONLY_ROLES)[number])

/** Label for an institution membership role as shown inside Campus. */
export const campRoleLabel = (role?: string | null): string => {
  switch ((role ?? "").toString().trim().toLowerCase()) {
    case "teacher":
    case "camp_teacher":
      return "Camp-Teacher"
    case "student":
    case "camp_student":
      return "Camp-Student"
    case "admin":
    case "camp_admin":
      return "Camp-Admin"
    case "owner":
      return "Owner"
    case "campus_admin":
      return "Campus admin"
    default:
      return role ? role.charAt(0).toUpperCase() + role.slice(1) : ""
  }
}
