/**
 * Centralized Campus OS permission matrix (Phase 1 — RBAC foundation).
 *
 * Permissions are `module.page.action` keys over the 12 workspaces plus the
 * Administration area. `ROLE_PERMISSIONS` maps every one of the seven roles to
 * its exact key set; `hasPermission()` is the single check the sidebar and
 * route guards consume.
 *
 * The backend remains the source of truth at runtime (endpoint audiences in
 * backend/app/services/campus_permissions.py) — this file is the client-side
 * contract both must agree on.
 */

import type { CampusRoleKey } from './roles';

// ---------------------------------------------------------------------------
// Modules and their pages
// ---------------------------------------------------------------------------

export const CAMPUS_MODULES = [
  'admissions',
  'people',
  'batches',
  'staff',
  'courses',
  'academics',
  'exams',
  'progress',
  'resources',
  'finance',
  'hostel',
  'transport',
  'administration',
  'services',
  'profile',
  'parent',
] as const;

export type CampusModule = (typeof CAMPUS_MODULES)[number];

type PermissionSpec = Record<string, readonly string[]>;

/** Pages and actions per module — the second and third segments of a key. */
const MODULE_PAGES: Record<CampusModule, PermissionSpec> = {
  admissions: {
    applications: ['view', 'edit', 'convert'],
    programs: ['view', 'manage'],
    intakes: ['view', 'manage'],
    inquiries: ['view', 'manage'],
    interviews: ['view', 'manage'],
    enrollment: ['view', 'manage'],
    settings: ['view', 'manage'],
  },
  people: {
    members: ['view', 'invite', 'edit'],
    roles: ['assign'],
    ids: ['mint', 'reset'],
    conduct: ['view', 'manage'],
    documents: ['view', 'manage'],
    guardians: ['view', 'manage'],
    transfers: ['view', 'manage'],
  },
  batches: {
    batches: ['view', 'manage'],
    students: ['view', 'assign'],
    mentors: ['view', 'manage'],
    sectioning: ['view', 'manage'],
    promotions: ['view', 'manage'],
  },
  staff: {
    leave: ['view', 'apply', 'approve'],
    substitutions: ['view', 'manage'],
    directory: ['view'],
    roles: ['view', 'manage'],
    workload: ['view'],
    payroll: ['view'],
  },
  courses: {
    courses: ['view', 'edit', 'publish'],
    catalog: ['view'],
    syllabus: ['view', 'edit'],
    faculty: ['view', 'manage'],
    materials: ['view', 'manage'],
    credits: ['view', 'manage'],
  },
  academics: {
    timetable: ['view', 'manage'],
    attendance: ['view', 'mark'],
    attendance_logs: ['view'],
    sessions: ['view', 'manage'],
    calendar: ['view', 'manage'],
    departments: ['view', 'manage'],
  },
  exams: {
    schedule: ['view', 'manage'],
    seating: ['view', 'manage'],
    invigilation: ['view'],
    grading: ['enter'],
    marks: ['view', 'enter'],
    results: ['view', 'publish'],
    reevaluation: ['view', 'request', 'manage'],
  },
  progress: {
    progress: ['view'],
    analytics: ['view'],
    growth: ['view'],
    atrisk: ['view'],
    outcomes: ['view'],
    reports: ['view', 'export'],
    comments: ['edit'],
  },
  resources: {
    bookings: ['view', 'manage'],
    library: ['view', 'manage'],
    inventory: ['view', 'manage'],
    issuereturn: ['view', 'manage'],
    procurement: ['view', 'manage'],
  },
  finance: {
    fees: ['view', 'collect', 'verify'],
    plans: ['view', 'manage'],
    discounts: ['view', 'manage'],
    reminders: ['view', 'manage'],
    reports: ['view', 'export'],
    dues: ['context', 'view'], // dues list + read-only context for non-finance roles
    scholarships: ['view', 'manage'],
    expenses: ['view', 'manage', 'approve'], // approve: management only (finance records & pays)
    receipts: ['view', 'reverse'], // reverse: Superadmin only
    followups: ['view', 'manage'], // promise-to-pay follow-ups (Phase F2)
    invoices: ['view', 'manage'], // F3 invoices & billing
    schemes: ['view', 'manage'], // F3 scholarship/concession schemes
    concessions: ['view', 'manage', 'approve'], // F3 concession maker-checker (approve: management)
    refunds: ['view', 'manage', 'approve'], // F3 refunds & deposits (approve: management; finance requests & pays)
    bulk_billing: ['view', 'manage'], // F3 bulk term billing
    adhoc_invoices: ['view', 'manage'], // F3 ad-hoc invoices
    sync_queue: ['view', 'manage'], // F3 cross-module sync
    vendors: ['view', 'manage'], // F4 vendors directory
    petty_cash: ['view', 'manage'], // F4 petty cash book
    cost_feed: ['view'], // F4 cross-module cost feed (read-only)
    fee_heads: ['view', 'manage'], // F4 fee heads master catalog
    fee_structures: ['view', 'manage'], // F4 fee structures config
    accounting_registers: ['view'], // F4 accounting registers (read-only)
    audit_trail: ['view'], // F4 compliance audit trail (read-only)
  },
  hostel: {
    blocks: ['view', 'manage'],
    rooms: ['allocate'],
    gatepass: ['view', 'request', 'approve'],
    visitors: ['view', 'manage'],
    residents: ['view'],
    rollcall: ['view', 'mark'],
    mess: ['view', 'manage'],
    complaints: ['view', 'manage'],
    feestatus: ['badge'], // read-only resident hostel-fee badge for non-finance roles
  },
  transport: {
    routes: ['view', 'edit'],
    boarding: ['view', 'mark'],
    assignments: ['view', 'manage'],
    vehicles: ['view', 'manage'],
    drivers: ['view', 'manage'],
    trips: ['view', 'manage'],
    maintenance: ['view', 'manage'],
    riderfees: ['badge'], // read-only allocated rider/bus fee badge for non-finance roles
  },
  services: {
    requests: ['view', 'manage'],
  },
  parent: {
    portal: ['view'],
    desk: ['view'], // campus staff answering parents (/guardian-desk)
  },
  profile: {
    view: ['view', 'edit'],
  },
  administration: {
    plan: ['view', 'manage'],
    trust: ['view', 'manage'],
    rolematrix: ['view', 'manage'],
    auditlogs: ['view'],
    impersonation: ['view'],
    campussettings: ['view', 'edit'],
  },
};

// ---------------------------------------------------------------------------
// Permission keys
// ---------------------------------------------------------------------------

export type PermissionKey = {
  [M in CampusModule]: {
    [P in keyof (typeof MODULE_PAGES)[M] & string]: `${M}.${P}.${(typeof MODULE_PAGES)[M][P][number]}`;
  }[keyof (typeof MODULE_PAGES)[M] & string];
}[CampusModule];

/** Every permission key, flat and sorted — derived, never hand-listed. */
export const ALL_PERMISSIONS: readonly PermissionKey[] = (
  CAMPUS_MODULES.flatMap((module) =>
    Object.entries(MODULE_PAGES[module]).flatMap(([page, actions]) =>
      actions.map((action) => `${module}.${page}.${action}` as PermissionKey),
    ),
  ) as PermissionKey[]
).sort();

// ---------------------------------------------------------------------------
// Per-role key sets (the RBAC matrix)
// ---------------------------------------------------------------------------

/** The SILEOS platform owner: subscriptions and tenants, not daily campus work. */
const SUPERADMIN: readonly PermissionKey[] = ALL_PERMISSIONS.filter((key) => key.startsWith('administration.'));

/** Camp-Admin (Owner): the top account of one institution. Runs People & Access for campus roles, integrations,
 *  audit logs and overrides, and reads (never changes) the SILEOS subscription. Oversight (view/approve) on Finance,
 *  Hostel and Transport; Campus Settings view/edit in Administration. */
const ADMIN: readonly PermissionKey[] = (
  [
    'parent.desk.view',
    // Admissions — full
    'admissions.applications.view', 'admissions.applications.edit', 'admissions.applications.convert',
    'admissions.programs.view', 'admissions.programs.manage',
    'admissions.intakes.view', 'admissions.intakes.manage',
    'admissions.inquiries.view', 'admissions.interviews.view',
    'admissions.enrollment.view', 'admissions.enrollment.manage',
    'admissions.settings.view',
    // People — full except role assignment
    'people.members.view', 'people.members.invite', 'people.members.edit',
    'people.ids.mint', 'people.ids.reset',
    'people.conduct.view', 'people.documents.view',
    'people.guardians.view', 'people.transfers.view',
    // Batches — full
    'batches.batches.view', 'batches.batches.manage',
    'batches.students.view', 'batches.students.assign',
    'batches.mentors.view', 'batches.sectioning.view', 'batches.promotions.view',
    // Staff — full
    'staff.leave.view', 'staff.leave.apply', 'staff.leave.approve',
    'staff.substitutions.view', 'staff.substitutions.manage',
    'staff.directory.view', 'staff.workload.view', 'staff.payroll.view',
    // Courses — full
    'courses.courses.view', 'courses.courses.edit', 'courses.courses.publish',
    'courses.catalog.view', 'courses.syllabus.view', 'courses.syllabus.edit',
    'courses.faculty.view', 'courses.faculty.manage',
    'courses.materials.view', 'courses.materials.manage',
    'courses.credits.view', 'courses.credits.manage',
    // Academics — full
    'academics.timetable.view', 'academics.timetable.manage',
    'academics.attendance.view', 'academics.attendance.mark',
    'academics.attendance_logs.view',
    'academics.sessions.view', 'academics.sessions.manage',
    'academics.calendar.view', 'academics.calendar.manage',
    'academics.departments.view', 'academics.departments.manage',
    // Exams — full
    'exams.schedule.view', 'exams.schedule.manage',
    'exams.seating.view', 'exams.seating.manage',
    'exams.invigilation.view',
    'exams.grading.enter', 'exams.marks.view', 'exams.marks.enter',
    'exams.results.view', 'exams.results.publish',
    'exams.reevaluation.view', 'exams.reevaluation.manage',
    // Progress — full
    'progress.progress.view', 'progress.analytics.view', 'progress.growth.view',
    'progress.atrisk.view', 'progress.outcomes.view',
    'progress.reports.view', 'progress.reports.export', 'progress.comments.edit',
    // Resources — full
    'resources.bookings.view', 'resources.bookings.manage',
    'resources.library.view', 'resources.library.manage',
    'resources.inventory.view', 'resources.issuereturn.view', 'resources.procurement.view',
    // Finance — oversight (view + approve/verify), no plan/discount setup
    'finance.fees.view', 'finance.fees.verify', 'finance.fees.collect',
    'finance.reports.view', 'finance.reports.export', 'finance.dues.context', 'finance.dues.view',
    'finance.scholarships.view', 'finance.scholarships.manage',
    'finance.receipts.view', 'finance.receipts.reverse',
    'finance.followups.view', 'finance.followups.manage',
    'finance.invoices.view', 'finance.invoices.manage',
    'finance.schemes.view', 'finance.schemes.manage',
    'finance.concessions.view', 'finance.concessions.manage', 'finance.concessions.approve',
    'finance.refunds.view', 'finance.refunds.manage', 'finance.refunds.approve',
    'finance.bulk_billing.view', 'finance.bulk_billing.manage',
    'finance.adhoc_invoices.view', 'finance.adhoc_invoices.manage',
    'finance.sync_queue.view', 'finance.sync_queue.manage',
    'finance.expenses.view', 'finance.expenses.manage', 'finance.expenses.approve',
    'finance.vendors.view', 'finance.vendors.manage',
    'finance.petty_cash.view', 'finance.petty_cash.manage',
    'finance.cost_feed.view',
    'finance.fee_heads.view', 'finance.fee_heads.manage',
    'finance.fee_structures.view', 'finance.fee_structures.manage',
    'finance.accounting_registers.view',
    'finance.audit_trail.view',
    // Hostel — oversight (view + approve)
    'hostel.blocks.view', 'hostel.rooms.allocate',
    'hostel.gatepass.view', 'hostel.gatepass.approve',
    'hostel.visitors.view', 'hostel.residents.view', 'hostel.feestatus.badge',
    'hostel.rollcall.view', 'hostel.mess.view', 'hostel.complaints.view', 'hostel.complaints.manage',
    // Transport — oversight (view + approve)
    'transport.routes.view', 'transport.assignments.view',
    'transport.boarding.view', 'transport.boarding.mark', 'transport.riderfees.badge',
    'transport.vehicles.view', 'transport.drivers.view', 'transport.trips.view', 'transport.maintenance.view',
    'transport.maintenance.manage',
    // Administration — everything for their own campus; the subscription is read-only
    'administration.campussettings.view', 'administration.campussettings.edit',
    'administration.plan.view', 'administration.trust.view', 'administration.trust.manage',
    'administration.rolematrix.view', 'administration.rolematrix.manage',
    'administration.auditlogs.view',
  ] as PermissionKey[]
).sort();

/** Camp-Teacher: scoped to their assigned courses/batches and their own records. */
const CAMP_TEACHER: readonly PermissionKey[] = (
  [
    // Batches/Students — view only
    'batches.batches.view', 'batches.students.view',
    // Courses — assigned only (view + edit content + materials, not publish)
    'courses.courses.view', 'courses.courses.edit',
    'courses.materials.view', 'courses.materials.manage',
    // Academics — timetable view, attendance/sessions for own batches
    'academics.timetable.view', 'academics.attendance.view', 'academics.attendance.mark',
    'academics.sessions.view', 'academics.sessions.manage',
    // Exams — grading and schedules for own batches, no publish
    'exams.schedule.view', 'exams.grading.enter', 'exams.marks.view', 'exams.marks.enter',
    'exams.invigilation.view',
    // Progress — mentees and at-risk view, report comments
    'progress.progress.view', 'progress.mentees.view', 'progress.atrisk.view', 'progress.comments.edit',
    // Resources — bookings and library
    'resources.bookings.view', 'resources.bookings.manage',
    'resources.library.view',
    // People — scoped directory view (own batch students)
    'people.members.view',
    // Self leave/profile
    'staff.leave.view', 'staff.leave.apply',
    // Parents: messages and meeting slots
    'parent.desk.view',
  ] as PermissionKey[]
).sort();

/** Camp-Student: self-only access. */
const CAMP_STUDENT: readonly PermissionKey[] = (
  [
    'academics.timetable.view', 'academics.attendance.view',
    'courses.courses.view',
    'exams.schedule.view', 'exams.marks.view',
    'exams.reevaluation.request',
    'progress.progress.view', 'progress.growth.view',
    'finance.fees.view', 'finance.dues.context',
    'hostel.gatepass.view', 'hostel.gatepass.request',
    'transport.boarding.view',
    'resources.library.view',
    'services.requests.view',
    'profile.view.view',
  ] as PermissionKey[]
).sort();

/** Finance: the full Finance workspace only, plus read-only dues context. */
const FINANCE: readonly PermissionKey[] = (
  [
    'finance.fees.view', 'finance.fees.collect', 'finance.fees.verify',
    'finance.plans.view', 'finance.plans.manage',
    'finance.discounts.view', 'finance.discounts.manage',
    'finance.reminders.view', 'finance.reminders.manage',
    'finance.reports.view', 'finance.reports.export',
    'finance.dues.context', 'finance.dues.view',
    'finance.scholarships.view', 'finance.scholarships.manage',
    'finance.expenses.view', 'finance.expenses.manage',
    'finance.receipts.view', // reversal is Superadmin-only
    'finance.followups.view', 'finance.followups.manage',
    'finance.invoices.view', 'finance.invoices.manage',
    'finance.schemes.view', 'finance.schemes.manage',
    'finance.concessions.view', 'finance.concessions.manage',
    'finance.refunds.view', 'finance.refunds.manage',
    'finance.bulk_billing.view', 'finance.bulk_billing.manage',
    'finance.adhoc_invoices.view', 'finance.adhoc_invoices.manage',
    'finance.sync_queue.view', 'finance.sync_queue.manage',
    'finance.vendors.view', 'finance.vendors.manage',
    'finance.petty_cash.view', 'finance.petty_cash.manage',
    'finance.cost_feed.view',
    'finance.fee_heads.view', 'finance.fee_heads.manage',
    'finance.fee_structures.view', 'finance.fee_structures.manage',
    'finance.accounting_registers.view',
    'finance.audit_trail.view',
    // Read-only context outside the workspace (fee handoff / billing info /
    // payroll visibility per the 7-account matrix)
    'admissions.applications.view',
    'people.members.view',
    'staff.payroll.view',
    'hostel.feestatus.badge',
    'transport.riderfees.badge',
  ] as PermissionKey[]
).sort();

/** Hostel: the full Hostel workspace only, plus read-only resident context. */
const HOSTEL: readonly PermissionKey[] = (
  [
    'hostel.blocks.view', 'hostel.blocks.manage',
    'hostel.rooms.allocate',
    'hostel.gatepass.view', 'hostel.gatepass.request', 'hostel.gatepass.approve',
    'hostel.visitors.view', 'hostel.visitors.manage',
    'hostel.residents.view', 'hostel.feestatus.badge',
    'hostel.rollcall.view', 'hostel.rollcall.mark',
    'hostel.mess.view', 'hostel.mess.manage',
    'hostel.complaints.view', 'hostel.complaints.manage',
    'parent.desk.view',
  ] as PermissionKey[]
).sort();

/** Manager: the full Transport workspace only, plus read-only rider context. */
const MANAGER: readonly PermissionKey[] = (
  [
    'transport.routes.view', 'transport.routes.edit',
    'transport.boarding.view', 'transport.boarding.mark',
    'transport.assignments.view', 'transport.assignments.manage',
    'transport.vehicles.view', 'transport.vehicles.manage',
    'transport.drivers.view', 'transport.drivers.manage',
    'transport.trips.view', 'transport.trips.manage',
    'transport.maintenance.view', 'transport.maintenance.manage',
    'transport.riderfees.badge',
    'parent.desk.view',
  ] as PermissionKey[]
).sort();

/** Parent: their own portal and nothing else. `/profile` needs no key, and `profile.view.view` would open /student/profile. */
const PARENT: readonly PermissionKey[] = ['parent.portal.view'];

/** The RBAC matrix: role → its exact permission keys. */
export const ROLE_PERMISSIONS: Record<CampusRoleKey, readonly PermissionKey[]> = {
  superadmin: SUPERADMIN,
  admin: ADMIN,
  camp_teacher: CAMP_TEACHER,
  camp_student: CAMP_STUDENT,
  finance: FINANCE,
  hostel: HOSTEL,
  manager: MANAGER,
  parent: PARENT,
};

// ---------------------------------------------------------------------------
// Saved limits (People & Access > Roles). They can only switch a default permission OFF.
// ---------------------------------------------------------------------------

const revoked: Partial<Record<CampusRoleKey, ReadonlySet<string>>> = {};
const listeners = new Set<() => void>();
let version = 0;

export const setRevokedPermissions = (role: CampusRoleKey, keys: readonly string[]): void => {
  if (role === "superadmin") return; // protected
  revoked[role] = new Set(keys);
  version += 1;
  listeners.forEach((listener) => listener());
};
export const subscribePermissions = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export const permissionsVersion = (): number => version;

// Modules the Superadmin switched off for this account's campus (Plan & Usage > feature flags).
const MODULE_PREFIXES: Record<string, readonly string[]> = {
  ADMISSIONS: ["admissions."], HOSTEL: ["hostel."], TRANSPORT: ["transport."], EXAMS: ["exams."], FINANCE: ["finance."],
  LIBRARY: ["resources.library.", "resources.issuereturn."],
  ONLINE_PAYMENTS: [], NOTICES: [], // no permission keys of their own: see useModuleEnabled
};
let disabledModules: ReadonlySet<string> = new Set();

export const setDisabledModules = (modules: readonly string[]): void => {
  disabledModules = new Set(modules);
  version += 1;
  listeners.forEach((listener) => listener());
};
export const isModuleEnabled = (role: CampusRoleKey, module: string): boolean => role === "superadmin" || !disabledModules.has(module);

const isRevoked = (role: CampusRoleKey, key: string): boolean =>
  (revoked[role]?.has(key) ?? false) ||
  (role !== "superadmin" && [...disabledModules].some((module) => MODULE_PREFIXES[module]?.some((prefix) => key.startsWith(prefix))));
const grantsFor = (role: CampusRoleKey): readonly PermissionKey[] =>
  (ROLE_PERMISSIONS[role] ?? []).filter((key) => !isRevoked(role, key));

/** True when the role holds the exact permission key. */
export const hasPermission = (role: CampusRoleKey, key: PermissionKey): boolean =>
  grantsFor(role).includes(key);

/** True when the role holds EVERY key in the list (empty list = true). */
export const hasEveryPermission = (role: CampusRoleKey, keys: readonly PermissionKey[]): boolean =>
  keys.every((key) => hasPermission(role, key));

/** True when the role holds ANY of the keys. */
export const hasAnyPermission = (role: CampusRoleKey, keys: readonly PermissionKey[]): boolean =>
  keys.some((key) => hasPermission(role, key));

/** Convenience: module-wide check — holds every key of that module. */
export const hasFullModule = (role: CampusRoleKey, module: CampusModule): boolean =>
  hasEveryPermission(
    role,
    ALL_PERMISSIONS.filter((key) => key.startsWith(`${module}.`)),
  );


// ---------------------------------------------------------------------------
// Hierarchical resolution (sashalms-style engine)
// ---------------------------------------------------------------------------

/**
 * Action implication: holding a stronger action at the same module.page
 * implicitly grants the weaker ones (manage ⊇ everything, edit ⊇ view…).
 */
const ACTION_IMPLIES: Record<string, readonly string[]> = {
  manage: ["view", "create", "edit", "approve", "delete", "export"],
  edit: ["view", "create"],
  create: ["view"],
  approve: ["view"],
  delete: ["view"],
  export: ["view"],
  assign: ["view"],
  collect: ["view"],
  verify: ["view", "approve"],
  mint: ["view"],
  reset: ["view"],
  mark: ["view", "edit"],
  request: ["view"],
  badge: [],
  context: ["view"],
  convert: ["view", "edit"],
  publish: ["view"],
};

/** True when `granted` implies the requested `action` at the same page. */
const actionImplies = (grantedAction: string, requestedAction: string): boolean => {
  if (grantedAction === requestedAction) return true;
  return (ACTION_IMPLIES[grantedAction] ?? []).includes(requestedAction);
};

/**
 * Hierarchical check: `hasPermission(role, "finance")` asks for the whole
 * module, `"finance.fees"` for the page, `"finance.fees.collect"` for the
 * exact action. A granted stronger key satisfies weaker asks.
 */
export const hasHierarchicalPermission = (
  role: CampusRoleKey,
  key: string,
): boolean => {
  const grants = grantsFor(role);
  const segments = key.split(".");
  if (segments.length === 1) {
    return grants.some((g) => g.startsWith(`${segments[0]}.`));
  }
  if (segments.length === 2) {
    return grants.some((g) => g.startsWith(`${segments[0]}.${segments[1]}.`));
  }
  if (isRevoked(role, key)) return false; // switched off stays off, even if a stronger action is on
  if (grants.includes(key as PermissionKey)) return true;
  // same page, stronger action implies the weaker one
  const [module, page, action] = segments;
  return grants.some((g) => {
    if (!g.startsWith(`${module}.${page}.`)) return false;
    const grantedAction = g.split(".")[2] ?? "";
    return actionImplies(grantedAction, action);
  });
};

/** Sanity helper for tests: the matrix covers only defined keys. */
export const matrixIsValid = (): boolean =>
  Object.values(ROLE_PERMISSIONS).every((keys) =>
    keys.every((key) => ALL_PERMISSIONS.includes(key)),
  );
