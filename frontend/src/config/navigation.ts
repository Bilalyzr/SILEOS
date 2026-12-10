/**
 * Centralized Campus OS navigation tree (Phase 1 — RBAC foundation).
 *
 * The complete branch tree for the 12 workspaces plus the Teacher Portal,
 * Student Portal and Administration area. Every sidebar item binds to the
 * permission key that gates it (see config/permissions.ts).
 *
 * Phase 1: this tree is the configuration source of truth for the rebuild.
 * The live sidebar (components/dashboard/DashboardSidebar.tsx + the campus
 * tabs in pages/institutions.tsx) still renders the existing sections and is
 * unchanged; migrating the renderer onto this tree is a later phase.
 * `route` values therefore use the CURRENT institution-scoped paths so this
 * file can be adopted without breaking any existing page.
 */
import {
  BedDouble,
  BellRing,
  BookOpen,
  BarChart3,
  Building2,
  Bus,
  CalendarDays,
  ClipboardList,
  CreditCard,
  FolderOpen,
  Megaphone,
  GraduationCap,
  Layers,
  ScrollText,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  WalletCards,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

import { hasPermission } from './permissions';
import type { PermissionKey } from './permissions';
import type { CampusRoleKey } from './roles';

export interface CampusNavNode {
  /** Stable key (used as the sidebar/test id). */
  key: string;
  label: string;
  icon: LucideIcon;
  /** Current institution-scoped path; ':institutionId' resolved at render. */
  route: string;
  /** The permission key that gates this item. */
  permission: PermissionKey;
}

export interface CampusNavBranch {
  key: string;
  label: string;
  /** Who the branch is built for (informational; access is permission-gated). */
  audience: readonly CampusRoleKey[];
  items: readonly CampusNavNode[];
}

const R = (section: string): string => `/institutions/:institutionId/${section}`;

/** The 12 workspaces + Administration, each bound to its permission key. */
export const WORKSPACE_BRANCHES: readonly CampusNavBranch[] = [
  {
    key: 'admissions',
    label: 'Admissions',
    audience: ['superadmin', 'admin', 'manager'],
    items: [
      { key: 'admissions-dashboard', label: 'Dashboard', icon: BarChart3, route: '/admissions/dashboard', permission: 'admissions.applications.view' },
      { key: 'admissions-inquiries', label: 'Inquiries', icon: Megaphone, route: '/admissions/inquiries', permission: 'admissions.inquiries.view' },
      { key: 'admissions-applications', label: 'Applications', icon: UserCheck, route: '/admissions/applications', permission: 'admissions.applications.view' },
      { key: 'admissions-interviews', label: 'Interviews', icon: CalendarDays, route: '/admissions/interviews', permission: 'admissions.interviews.view' },
      { key: 'admissions-enrollment', label: 'Enrollment', icon: GraduationCap, route: '/admissions/enrollment', permission: 'admissions.enrollment.view' },
      { key: 'admissions-settings', label: 'Settings', icon: FolderOpen, route: '/admissions/settings', permission: 'admissions.settings.view' },
    ],
  },
  {
    key: 'people',
    label: 'People',
    audience: ['superadmin', 'admin', 'manager'],
    items: [
      { key: 'people-dashboard', label: 'Dashboard', icon: BarChart3, route: '/people/dashboard', permission: 'people.members.view' },
      { key: 'people-directory', label: 'Directory', icon: Users, route: '/people/directory', permission: 'people.members.view' },
      { key: 'people-conduct', label: 'Attendance & conduct', icon: ClipboardList, route: '/people/attendance-conduct', permission: 'people.conduct.view' },
      { key: 'people-documents', label: 'Documents', icon: FolderOpen, route: '/people/documents', permission: 'people.documents.view' },
      { key: 'people-guardians', label: 'Guardians', icon: UserPlus, route: '/people/guardians', permission: 'people.guardians.view' },
      { key: 'people-transfers', label: 'Transfers & alumni', icon: GraduationCap, route: '/people/transfers-alumni', permission: 'people.transfers.view' },
      { key: 'people-ids', label: 'Camp IDs', icon: UserPlus, route: R('people'), permission: 'people.ids.mint' },
    ],
  },
  {
    key: 'batches',
    label: 'Batches',
    audience: ['superadmin', 'admin', 'manager', 'camp_teacher', 'camp_student'],
    items: [
      { key: 'batches-dashboard', label: 'Dashboard', icon: BarChart3, route: '/batches/dashboard', permission: 'batches.batches.view' },
      { key: 'batches-active', label: 'Active batches', icon: Layers, route: '/batches/active', permission: 'batches.batches.view' },
      { key: 'batches-allocation', label: 'Student allocation', icon: UserPlus, route: '/batches/allocation', permission: 'batches.students.assign' },
      { key: 'batches-mentors', label: 'Mentors', icon: Users, route: '/batches/mentors', permission: 'batches.mentors.view' },
      { key: 'batches-sectioning', label: 'Sectioning', icon: FolderOpen, route: '/batches/sectioning', permission: 'batches.sectioning.view' },
      { key: 'batches-promotions', label: 'Promotions', icon: GraduationCap, route: '/batches/promotions', permission: 'batches.promotions.view' },
    ],
  },
  {
    key: 'staff',
    label: 'Staff',
    audience: ['superadmin', 'admin', 'manager', 'camp_teacher'],
    items: [
      { key: 'staff-dashboard', label: 'Dashboard', icon: BarChart3, route: '/staff/dashboard', permission: 'staff.leave.view' },
      { key: 'staff-directory', label: 'Directory', icon: Users, route: '/staff/directory', permission: 'staff.directory.view' },
      { key: 'staff-roles', label: 'Roles & access', icon: ShieldCheck, route: '/staff/roles-access', permission: 'staff.roles.manage' },
      { key: 'staff-attendance', label: 'Attendance & leave', icon: CalendarDays, route: '/staff/attendance-leave', permission: 'staff.leave.view' },
      { key: 'staff-workload', label: 'Workload', icon: Layers, route: '/staff/workload', permission: 'staff.workload.view' },
      { key: 'staff-payroll', label: 'Payroll info', icon: WalletCards, route: '/staff/payroll-info', permission: 'staff.payroll.view' },
    ],
  },
  {
    key: 'courses',
    label: 'Courses',
    audience: ['superadmin', 'admin', 'manager', 'camp_teacher', 'camp_student'],
    items: [
      { key: 'courses-list', label: 'Courses', icon: BookOpen, route: R('courses'), permission: 'courses.courses.view' },
    ],
  },
  {
    key: 'academics',
    label: 'Academics',
    audience: ['superadmin', 'admin', 'manager', 'camp_teacher', 'camp_student'],
    items: [
      { key: 'academics-calendar', label: 'Timetable & calendar', icon: CalendarDays, route: R('academics'), permission: 'academics.timetable.view' },
      { key: 'academics-attendance', label: 'Attendance', icon: ClipboardList, route: R('academics'), permission: 'academics.attendance.view' },
      { key: 'academics-sessions', label: 'Sessions', icon: GraduationCap, route: R('academics'), permission: 'academics.sessions.view' },
    ],
  },
  {
    key: 'exams',
    label: 'Exams',
    audience: ['superadmin', 'admin', 'manager', 'camp_teacher', 'camp_student'],
    items: [
      { key: 'exams-schedule', label: 'Schedule & papers', icon: ClipboardList, route: R('exams'), permission: 'exams.schedule.view' },
      { key: 'exams-marks', label: 'Marks & grading', icon: BarChart3, route: R('exams'), permission: 'exams.marks.view' },
    ],
  },
  {
    key: 'progress',
    label: 'Progress',
    audience: ['superadmin', 'admin', 'manager', 'camp_teacher', 'camp_student'],
    items: [
      { key: 'progress-reports', label: 'Progress reports', icon: BarChart3, route: R('reports'), permission: 'progress.progress.view' },
      { key: 'progress-mentees', label: 'Mentees & at-risk', icon: Users, route: R('reports'), permission: 'progress.mentees.view' },
    ],
  },
  {
    key: 'resources',
    label: 'Resources',
    audience: ['superadmin', 'admin', 'manager', 'camp_teacher', 'camp_student'],
    items: [
      { key: 'resources-dashboard', label: 'Dashboard', icon: BarChart3, route: '/resources/dashboard', permission: 'resources.library.view' },
      { key: 'resources-library', label: 'Library', icon: BookOpen, route: '/resources/library', permission: 'resources.library.view' },
      { key: 'resources-bookings', label: 'Bookings', icon: FolderOpen, route: '/resources/bookings', permission: 'resources.bookings.view' },
      { key: 'resources-inventory', label: 'Inventory', icon: Layers, route: '/resources/inventory', permission: 'resources.inventory.view' },
      { key: 'resources-issuereturn', label: 'Issue & return', icon: UserCheck, route: '/resources/issue-return', permission: 'resources.issuereturn.view' },
      { key: 'resources-procurement', label: 'Procurement', icon: WalletCards, route: '/resources/procurement', permission: 'resources.procurement.view' },
    ],
  },
  {
    key: 'finance',
    label: 'Finance',
    audience: ['superadmin', 'admin', 'manager', 'finance', 'camp_student'],
    items: [
      { key: 'finance-dashboard', label: 'Dashboard', icon: BarChart3, route: '/finance/dashboard', permission: 'finance.fees.view' },
      { key: 'finance-collection', label: 'Payment desk', icon: WalletCards, route: '/finance/collection', permission: 'finance.fees.collect' },
      { key: 'finance-invoices', label: 'Invoices & receipts', icon: FolderOpen, route: '/finance/invoices', permission: 'finance.fees.view' },
      { key: 'finance-dues', label: 'Pending dues', icon: CreditCard, route: '/finance/dues', permission: 'finance.dues.view' },
      { key: 'finance-scholarships', label: 'Scholarships', icon: GraduationCap, route: '/finance/scholarships', permission: 'finance.scholarships.view' },
      { key: 'finance-expenses', label: 'Expenses & payouts', icon: WalletCards, route: '/finance/expenses', permission: 'finance.expenses.view' },
      { key: 'finance-reports', label: 'Reports & exports', icon: BarChart3, route: '/finance/reports', permission: 'finance.reports.export' },
    ],
  },
  {
    key: 'hostel',
    label: 'Hostel',
    audience: ['superadmin', 'admin', 'manager', 'hostel', 'camp_student'],
    items: [
      { key: 'hostel-dashboard', label: 'Dashboard', icon: BedDouble, route: '/hostel/dashboard', permission: 'hostel.blocks.view' },
      { key: 'hostel-buildings', label: 'Buildings & rooms', icon: Building2, route: '/hostel/buildings-rooms', permission: 'hostel.blocks.view' },
      { key: 'hostel-allocation', label: 'Allocation', icon: UserPlus, route: '/hostel/allocation', permission: 'hostel.rooms.allocate' },
      { key: 'hostel-residents', label: 'Residents', icon: Users, route: '/hostel/residents', permission: 'hostel.residents.view' },
      { key: 'hostel-rollcall', label: 'Roll call', icon: ClipboardList, route: '/hostel/roll-call', permission: 'hostel.rollcall.view' },
      { key: 'hostel-gatepasses', label: 'Gate passes', icon: ClipboardList, route: '/hostel/gate-passes', permission: 'hostel.gatepass.view' },
      { key: 'hostel-mess', label: 'Mess', icon: Layers, route: '/hostel/mess', permission: 'hostel.mess.view' },
      { key: 'hostel-complaints', label: 'Complaints', icon: Megaphone, route: '/hostel/complaints', permission: 'hostel.complaints.view' },
    ],
  },
  {
    key: 'transport',
    label: 'Transport',
    audience: ['superadmin', 'admin', 'manager', 'camp_student'],
    items: [
      { key: 'transport-dashboard', label: 'Dashboard', icon: Bus, route: '/transport/dashboard', permission: 'transport.routes.view' },
      { key: 'transport-routes', label: 'Routes & stops', icon: Layers, route: '/transport/routes', permission: 'transport.routes.view' },
      { key: 'transport-vehicles', label: 'Vehicles', icon: Bus, route: '/transport/vehicles', permission: 'transport.vehicles.view' },
      { key: 'transport-drivers', label: 'Drivers & attendants', icon: UserCheck, route: '/transport/drivers', permission: 'transport.drivers.view' },
      { key: 'transport-allocation', label: 'Pass allocation', icon: UserPlus, route: '/transport/allocation', permission: 'transport.assignments.view' },
      { key: 'transport-triplogs', label: 'Trip logs', icon: CalendarDays, route: '/transport/trip-logs', permission: 'transport.trips.view' },
      { key: 'transport-maintenance', label: 'Maintenance', icon: Wrench, route: '/transport/maintenance', permission: 'transport.maintenance.view' },
    ],
  },
  {
    key: 'administration',
    label: 'Administration',
    audience: ['superadmin', 'admin'],
    items: [
      { key: 'admin-settings', label: 'Campus settings', icon: Building2, route: '/administration/settings', permission: 'administration.campussettings.view' },
      { key: 'admin-plan', label: 'Plan & usage', icon: CreditCard, route: '/administration/plan-usage', permission: 'administration.plan.manage' },
      { key: 'admin-trust', label: 'Trust & integrations', icon: ShieldCheck, route: '/administration/trust-integrations', permission: 'administration.trust.manage' },
      { key: 'admin-rolematrix', label: 'Role matrix', icon: Users, route: '/administration/role-matrix', permission: 'administration.rolematrix.manage' },
      { key: 'admin-auditlogs', label: 'Audit logs', icon: ScrollText, route: '/administration/audit-logs', permission: 'administration.auditlogs.view' },
    ],
  },
];

/** The Teacher Portal: a teacher's own teaching day. */
export const TEACHER_PORTAL_BRANCH: readonly CampusNavNode[] = [
  { key: 'teacher-today', label: 'My teaching day', icon: BellRing, route: '/teacher/dashboard', permission: 'academics.timetable.view' },
  { key: 'teacher-courses', label: 'My courses', icon: BookOpen, route: '/teacher/dashboard', permission: 'courses.courses.view' },
  { key: 'teacher-attendance', label: 'Attendance', icon: ClipboardList, route: '/teacher/dashboard', permission: 'academics.attendance.mark' },
  { key: 'teacher-grading', label: 'Grading', icon: BarChart3, route: '/teacher/dashboard', permission: 'exams.grading.enter' },
  { key: 'teacher-leave', label: 'My leave', icon: CalendarDays, route: '/teacher/dashboard', permission: 'staff.leave.view' },
];

/** The Student Portal: a student's own campus day. */
export const STUDENT_PORTAL_BRANCH: readonly CampusNavNode[] = [
  { key: 'student-academics', label: 'My academics', icon: GraduationCap, route: '/student/dashboard', permission: 'academics.timetable.view' },
  { key: 'student-courses', label: 'My courses', icon: BookOpen, route: '/student/dashboard', permission: 'courses.courses.view' },
  { key: 'student-exams', label: 'Exams & results', icon: ClipboardList, route: '/student/dashboard', permission: 'exams.schedule.view' },
  { key: 'student-fees', label: 'My fees', icon: WalletCards, route: '/student/dashboard', permission: 'finance.fees.view' },
  { key: 'student-hostel', label: 'My hostel', icon: BedDouble, route: '/student/dashboard', permission: 'hostel.gatepass.view' },
  { key: 'student-transport', label: 'My transport', icon: Bus, route: '/student/dashboard', permission: 'transport.routes.view' },
  { key: 'student-library', label: 'Library', icon: BookOpen, route: '/student/dashboard', permission: 'resources.library.view' },
];

/** Branches visible to a role: the role must hold at least one item's permission. */
export const branchesForRole = (role: CampusRoleKey): readonly CampusNavBranch[] =>
  WORKSPACE_BRANCHES.filter((branch) =>
    branch.items.some((item) => hasPermission(role, item.permission)),
  );

/**
 * The permission key that gates each existing campus workspace section
 * (`/institutions/:institutionId/{section}`). Overview/Today/Daily/Resources
 * are open to every member and have no key. Sections without an exact key
 * (e.g. hostel for a camp_student, who sees only their own room) are still
 * governed by the role's section list — `sectionsForRole` in
 * pages/institutions.tsx — so self-service views never 403.
 */
export const SECTION_PERMISSIONS = {
  admissions: "admissions.applications.view",
  people: "people.members.view",
  students: "batches.students.view",
  staff: "staff.leave.view",
  courses: "courses.courses.view",
  academics: "academics.timetable.view",
  exams: "exams.schedule.view",
  progress: "progress.progress.view",
  finance: "finance.fees.view",
  hostel: "hostel.blocks.view",
  transport: "transport.routes.view",
  plan: "administration.plan.view",
  settings: "administration.campussettings.view",
  trust: "administration.trust.view",
} as const satisfies Record<string, PermissionKey>;

export type CampusSectionKey = keyof typeof SECTION_PERMISSIONS;
