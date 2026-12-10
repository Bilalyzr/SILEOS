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
  GraduationCap,
  Layers,
  ScrollText,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  WalletCards,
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
      { key: 'admissions-applications', label: 'Applications', icon: UserCheck, route: R('admissions'), permission: 'admissions.applications.view' },
      { key: 'admissions-programs', label: 'Programs & intakes', icon: FolderOpen, route: R('admissions'), permission: 'admissions.programs.view' },
    ],
  },
  {
    key: 'people',
    label: 'People',
    audience: ['superadmin', 'admin', 'manager'],
    items: [
      { key: 'people-members', label: 'Members', icon: Users, route: R('people'), permission: 'people.members.view' },
      { key: 'people-ids', label: 'Camp IDs', icon: UserPlus, route: R('people'), permission: 'people.ids.mint' },
    ],
  },
  {
    key: 'batches',
    label: 'Batches',
    audience: ['superadmin', 'admin', 'manager', 'camp_teacher', 'camp_student'],
    items: [
      { key: 'batches-list', label: 'Batches', icon: Layers, route: R('batches'), permission: 'batches.batches.view' },
      { key: 'batches-students', label: 'Students', icon: Users, route: R('batches'), permission: 'batches.students.view' },
    ],
  },
  {
    key: 'staff',
    label: 'Staff',
    audience: ['superadmin', 'admin', 'manager', 'camp_teacher'],
    items: [
      { key: 'staff-leave', label: 'Leave & duty', icon: CalendarDays, route: R('staff'), permission: 'staff.leave.view' },
      { key: 'staff-substitutions', label: 'Substitutions', icon: Users, route: R('staff'), permission: 'staff.substitutions.view' },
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
      { key: 'resources-library', label: 'Library', icon: BookOpen, route: R('resources'), permission: 'resources.library.view' },
      { key: 'resources-bookings', label: 'Bookings', icon: FolderOpen, route: R('resources'), permission: 'resources.bookings.view' },
    ],
  },
  {
    key: 'finance',
    label: 'Finance',
    audience: ['superadmin', 'admin', 'manager', 'finance', 'camp_student'],
    items: [
      { key: 'finance-fees', label: 'Fees & payments', icon: WalletCards, route: R('finance'), permission: 'finance.fees.view' },
      { key: 'finance-plans', label: 'Plans & discounts', icon: CreditCard, route: R('finance'), permission: 'finance.plans.view' },
      { key: 'finance-collection', label: 'Collection reports', icon: BarChart3, route: R('finance'), permission: 'finance.reports.view' },
    ],
  },
  {
    key: 'hostel',
    label: 'Hostel',
    audience: ['superadmin', 'admin', 'manager', 'hostel', 'camp_student'],
    items: [
      { key: 'hostel-blocks', label: 'Blocks & rooms', icon: BedDouble, route: R('hostel'), permission: 'hostel.blocks.view' },
      { key: 'hostel-gatepass', label: 'Gate passes', icon: ClipboardList, route: R('hostel'), permission: 'hostel.gatepass.view' },
      { key: 'hostel-visitors', label: 'Visitors', icon: Users, route: R('hostel'), permission: 'hostel.visitors.view' },
    ],
  },
  {
    key: 'transport',
    label: 'Transport',
    audience: ['superadmin', 'admin', 'manager', 'camp_student'],
    items: [
      { key: 'transport-routes', label: 'Routes & boarding', icon: Bus, route: R('transport'), permission: 'transport.routes.view' },
      { key: 'transport-assignments', label: 'Assignments', icon: UserCheck, route: R('transport'), permission: 'transport.assignments.view' },
    ],
  },
  {
    key: 'administration',
    label: 'Administration',
    audience: ['superadmin', 'admin'],
    items: [
      { key: 'admin-plan', label: 'Plan & usage', icon: CreditCard, route: R('plan'), permission: 'administration.plan.view' },
      { key: 'admin-trust', label: 'Trust & integrations', icon: ShieldCheck, route: R('trust'), permission: 'administration.trust.view' },
      { key: 'admin-rolematrix', label: 'Role matrix', icon: Users, route: R('settings'), permission: 'administration.rolematrix.view' },
      { key: 'admin-auditlogs', label: 'Audit logs', icon: ScrollText, route: R('settings'), permission: 'administration.auditlogs.view' },
      { key: 'admin-settings', label: 'Campus settings', icon: Building2, route: R('settings'), permission: 'administration.campussettings.view' },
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
