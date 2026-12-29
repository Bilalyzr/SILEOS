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
  Eye,
  FileText,
  Layers,
  ScrollText,
  ShieldCheck, ShieldAlert,
  UserCheck,
  User,
  UserPlus,
  LayoutDashboard,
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
      { key: 'admissions-desk', label: 'Admissions desk', icon: Layers, route: '/admissions/desk', permission: 'admissions.applications.view' },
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
      { key: 'people-desk', label: 'Student desk', icon: Layers, route: '/people/desk', permission: 'people.members.view' },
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
      { key: 'batches-desk', label: 'Batches desk', icon: Layers, route: '/batches/desk', permission: 'batches.batches.view' },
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
      { key: 'staff-desk', label: 'Staff desk', icon: Layers, route: '/staff/desk', permission: 'staff.directory.view' },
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
      { key: 'courses-dashboard', label: 'Dashboard', icon: BarChart3, route: '/courses/dashboard', permission: 'courses.courses.view' },
      { key: 'courses-catalog', label: 'Course catalog', icon: BookOpen, route: '/courses/catalog', permission: 'courses.catalog.view' },
      { key: 'courses-syllabus', label: 'Syllabus & curriculum', icon: FolderOpen, route: '/courses/syllabus', permission: 'courses.syllabus.view' },
      { key: 'courses-faculty', label: 'Faculty mapping', icon: UserCheck, route: '/courses/faculty', permission: 'courses.faculty.view' },
      { key: 'courses-materials', label: 'Study materials', icon: FolderOpen, route: '/courses/materials', permission: 'courses.materials.view' },
      { key: 'courses-credits', label: 'Credits & prerequisites', icon: Layers, route: '/courses/credits', permission: 'courses.credits.view' },
    ],
  },
  {
    key: 'academics',
    label: 'Academics',
    audience: ['superadmin', 'admin', 'manager', 'camp_teacher', 'camp_student'],
    items: [
      { key: 'academics-dashboard', label: 'Dashboard', icon: BarChart3, route: '/academics/dashboard', permission: 'academics.timetable.view' },
      { key: 'academics-desk', label: 'Academics desk', icon: Layers, route: '/academics/desk', permission: 'academics.timetable.manage' },
      { key: 'academics-calendar', label: 'Academic calendar', icon: CalendarDays, route: '/academics/calendar', permission: 'academics.calendar.view' },
      { key: 'academics-timetables', label: 'Class timetables', icon: CalendarDays, route: '/academics/timetables', permission: 'academics.timetable.manage' },
      { key: 'academics-attendancelogs', label: 'Attendance logs', icon: ClipboardList, route: '/academics/attendance-logs', permission: 'academics.attendance_logs.view' },
      { key: 'academics-sessionlogs', label: 'Session logs', icon: GraduationCap, route: '/academics/session-logs', permission: 'academics.sessions.view' },
      { key: 'academics-departments', label: 'Departments & programs', icon: Layers, route: '/academics/departments', permission: 'academics.departments.view' },
    ],
  },
  {
    key: 'exams',
    label: 'Exams',
    audience: ['superadmin', 'admin', 'manager', 'camp_teacher', 'camp_student'],
    items: [
      { key: 'exams-dashboard', label: 'Dashboard', icon: BarChart3, route: '/exams/dashboard', permission: 'exams.schedule.view' },
      { key: 'exams-desk', label: 'Exam controller desk', icon: UserCheck, route: '/exams/desk', permission: 'exams.schedule.manage' },
      { key: 'exams-seating', label: 'Schedules & seating', icon: CalendarDays, route: '/exams/schedules-seating', permission: 'exams.seating.view' },
      { key: 'exams-halltickets', label: 'Hall tickets & invigilation', icon: UserCheck, route: '/exams/hall-tickets', permission: 'exams.invigilation.view' },
      { key: 'exams-marks', label: 'Marks & grading', icon: BarChart3, route: '/exams/marks-grading', permission: 'exams.marks.view' },
      { key: 'exams-results', label: 'Results & report cards', icon: GraduationCap, route: '/exams/results-report-cards', permission: 'exams.results.view' },
      { key: 'exams-reevaluation', label: 'Re-evaluation', icon: FolderOpen, route: '/exams/re-evaluation', permission: 'exams.reevaluation.view' },
    ],
  },
  {
    key: 'progress',
    label: 'Progress',
    audience: ['superadmin', 'admin', 'manager', 'camp_teacher', 'camp_student'],
    items: [
      { key: 'progress-dashboard', label: 'Dashboard', icon: BarChart3, route: '/progress/dashboard', permission: 'progress.progress.view' },
      { key: 'progress-analytics', label: 'Performance analytics', icon: BarChart3, route: '/progress/analytics', permission: 'progress.analytics.view' },
      { key: 'progress-growth', label: 'Term-over-term growth', icon: GraduationCap, route: '/progress/growth', permission: 'progress.growth.view' },
      { key: 'progress-atrisk', label: 'At-risk & interventions', icon: Users, route: '/progress/at-risk', permission: 'progress.atrisk.view' },
      { key: 'progress-outcomes', label: 'Outcome tracking', icon: FolderOpen, route: '/progress/outcome-tracking', permission: 'progress.outcomes.view' },
      { key: 'progress-reports', label: 'Progress reports', icon: ClipboardList, route: '/progress/reports', permission: 'progress.reports.view' },
    ],
  },
  {
    key: 'resources',
    label: 'Resources',
    audience: ['superadmin', 'admin', 'manager', 'camp_teacher', 'camp_student'],
    items: [
      { key: 'resources-dashboard', label: 'Dashboard', icon: BarChart3, route: '/resources/dashboard', permission: 'resources.library.view' },
      { key: 'resources-desk', label: 'Resources desk', icon: Layers, route: '/resources/desk', permission: 'resources.bookings.manage' },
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
    audience: ['superadmin', 'admin', 'manager', 'finance'],
    items: [
      { key: 'finance-dashboard', label: 'Dashboard', icon: BarChart3, route: '/finance/dashboard', permission: 'finance.reports.view' },
      { key: 'finance-collection', label: 'Payment desk', icon: WalletCards, route: '/finance/collection', permission: 'finance.fees.collect' },
      { key: 'finance-invoices', label: 'Invoices & receipts', icon: FolderOpen, route: '/finance/invoices', permission: 'finance.invoices.view' },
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
      { key: 'hostel-dashboard', label: 'Hostel Dashboard', icon: BedDouble, route: '/hostel/dashboard', permission: 'hostel.blocks.view' },
      { key: 'hostel-buildings', label: 'Buildings & Rooms', icon: Building2, route: '/hostel/buildings-rooms', permission: 'hostel.blocks.view' },
      { key: 'hostel-allocation', label: 'Allocation & Transfers', icon: UserPlus, route: '/hostel/allocation', permission: 'hostel.rooms.allocate' },
      { key: 'hostel-residents', label: 'Residents & Visitors', icon: Users, route: '/hostel/residents', permission: 'hostel.residents.view' },
      { key: 'hostel-rollcall', label: 'Roll Call', icon: ClipboardList, route: '/hostel/roll-call', permission: 'hostel.rollcall.view' },
      { key: 'hostel-gatepasses', label: 'Gate Passes', icon: ClipboardList, route: '/hostel/gate-passes', permission: 'hostel.gatepass.view' },
      { key: 'hostel-mess', label: 'Mess & Dining', icon: Layers, route: '/hostel/mess', permission: 'hostel.mess.view' },
      { key: 'hostel-complaints', label: 'Complaints & Maintenance', icon: Megaphone, route: '/hostel/complaints', permission: 'hostel.complaints.view' },
      { key: 'hostel-parent-desk', label: 'Parent Desk', icon: Megaphone, route: '/guardian-desk', permission: 'parent.desk.view' },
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
      { key: 'transport-parent-desk', label: 'Parent Desk', icon: Megaphone, route: '/guardian-desk', permission: 'parent.desk.view' },
    ],
  },
  {
    key: 'administration',
    label: 'Administration',
    audience: ['superadmin', 'admin'],
    items: [
      { key: 'admin-approvals', label: 'Approvals desk', icon: ShieldCheck, route: '/approvals/desk', permission: 'administration.campussettings.view' },
      { key: 'admin-settings-desk', label: 'Settings desk', icon: Building2, route: '/administration/desk', permission: 'administration.campussettings.view' },
      { key: 'admin-plan', label: 'Plan & usage', icon: CreditCard, route: '/administration/plan-usage', permission: 'administration.plan.manage' },
      { key: 'admin-institution', label: 'Institution', icon: Building2, route: '/administration/institution', permission: 'administration.plan.manage' },
      { key: 'admin-trust', label: 'Trust & integrations', icon: ShieldCheck, route: '/administration/trust-integrations', permission: 'administration.trust.manage' },
      { key: 'admin-rolematrix', label: 'People & Access', icon: Users, route: '/administration/people-access', permission: 'administration.rolematrix.manage' },
      { key: 'admin-overrides', label: 'Critical overrides', icon: ShieldAlert, route: '/administration/overrides', permission: 'administration.trust.manage' },
      { key: 'admin-auditlogs', label: 'Audit logs', icon: ScrollText, route: '/administration/audit-logs', permission: 'administration.auditlogs.view' },
      { key: 'admin-impersonation', label: 'Impersonation audit', icon: Eye, route: '/administration/impersonation-audit', permission: 'administration.impersonation.view' },
    ],
  },
];

/** The Teacher Portal: a teacher's own teaching day. */
export const TEACHER_PORTAL_BRANCH: readonly CampusNavNode[] = [
  { key: 'teacher-dashboard', label: 'Dashboard', icon: LayoutDashboard, route: '/teacher/dashboard', permission: 'academics.timetable.view' },
  { key: 'teacher-academics', label: 'Timetable & Attendance', icon: CalendarDays, route: '/teacher/academics', permission: 'academics.attendance.mark' },
  { key: 'teacher-courses', label: 'Courses & Assignments', icon: BookOpen, route: '/teacher/courses', permission: 'courses.courses.view' },
  { key: 'teacher-batches', label: 'My Batches & Students', icon: Layers, route: '/teacher/batches', permission: 'batches.students.view' },
  { key: 'teacher-exams', label: 'Exams & Grading', icon: ClipboardList, route: '/teacher/exams', permission: 'exams.marks.enter' },
  { key: 'teacher-progress', label: 'Student Progress', icon: BarChart3, route: '/teacher/progress', permission: 'progress.mentees.view' },
  { key: 'teacher-resources', label: 'Resources & Bookings', icon: FolderOpen, route: '/teacher/resources', permission: 'resources.bookings.view' },
  { key: 'teacher-parent-desk', label: 'Parent Desk', icon: Megaphone, route: '/guardian-desk', permission: 'parent.desk.view' },
  { key: 'teacher-profile', label: 'My Leave & Profile', icon: UserCheck, route: '/teacher/profile', permission: 'staff.leave.view' },
];

/** The Student Portal: a student's own campus day. */
export const STUDENT_PORTAL_BRANCH: readonly CampusNavNode[] = [
  { key: 'student-dashboard', label: 'Dashboard', icon: LayoutDashboard, route: '/student/dashboard', permission: 'academics.timetable.view' },
  { key: 'student-academics', label: 'Timetable & Attendance', icon: CalendarDays, route: '/student/academics', permission: 'academics.timetable.view' },
  { key: 'student-courses', label: 'Courses & Assignments', icon: BookOpen, route: '/student/courses', permission: 'courses.courses.view' },
  { key: 'student-exams', label: 'Exams & Results', icon: ClipboardList, route: '/student/exams', permission: 'exams.schedule.view' },
  { key: 'student-progress', label: 'My Progress', icon: BarChart3, route: '/student/progress', permission: 'progress.progress.view' },
  { key: 'student-fees', label: 'My Fees', icon: WalletCards, route: '/student/fees', permission: 'finance.fees.view' },
  { key: 'student-services', label: 'Campus Services', icon: BedDouble, route: '/student/services', permission: 'hostel.gatepass.view' },
  { key: 'student-requests', label: 'Notices & Requests', icon: FileText, route: '/student/requests', permission: 'services.requests.view' },
  { key: 'student-profile', label: 'My Profile', icon: User, route: '/student/profile', permission: 'profile.view.view' },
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
