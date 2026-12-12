/**
 * Campus role groups, in one place. They mirror the backend groups in
 * backend/app/services/campus_permissions.py, which is what actually enforces
 * access: these only decide what to show. Change both together.
 */
export const MANAGERS = ["owner", "admin"] as const;
export const OPERATIONS = ["owner", "admin"] as const;
export const STAFF = ["owner", "admin", "teacher"] as const;
export const FEE_OPS = ["owner", "admin", "finance"] as const;
export const WARDEN_OPS = ["owner", "admin", "warden"] as const;
export const HOSTEL_STAFF = ["owner", "admin", "teacher", "warden"] as const;
export const CAMP_ID_CREATORS = ["owner", "admin", "teacher", "parent"] as const;

type Group = readonly string[];
const within = (group: Group) => (role: string | null | undefined) => !!role && group.includes(role);

export const isManager = within(MANAGERS);
export const isOperations = within(OPERATIONS);
export const isStaff = within(STAFF);
export const isFeeOps = within(FEE_OPS);
export const isWardenOps = within(WARDEN_OPS);
export const isHostelStaff = within(HOSTEL_STAFF);
export const canCreateCampusIds = within(CAMP_ID_CREATORS);

/** Roles that run one service (fees, hostel, transport): their Overview is that service's dashboard. */
export const SERVICE_ROLES = ["finance", "warden", "transport", "manager"] as const;
export type ServiceRole = (typeof SERVICE_ROLES)[number];
export const isServiceRole = (role?: string | null): role is ServiceRole => !!role && (SERVICE_ROLES as readonly string[]).includes(role);
