/**
 * The campus admin and SILEOS Superadmin sidebars. The admin runs the institution; the Superadmin only the subscription.
 * Every entry is filtered by permission, and the same keys refuse a direct URL.
 */
import {
  BedDouble, Briefcase, Bus, CalendarDays, ClipboardCheck, CreditCard, FolderOpen, GraduationCap, Layers, LayoutDashboard, ScrollText,
  Settings, ShieldCheck, UserCog, ShieldAlert, UserPlus, Users, Wallet, type LucideIcon, Building2 } from "lucide-react";
import type { SidebarItem } from "@/components/dashboard/DashboardSidebar";
import type { PermissionKey } from "@/config/permissions";

interface Entry { label: string; to: string; icon: LucideIcon; permission: PermissionKey }
interface Group { label: string; icon: LucideIcon; entries: readonly Entry[] }

const GROUPS: readonly Group[] = [
  { label: "Core Operations", icon: Layers, entries: [
    { label: "Approvals Hub", to: "/approvals/desk", icon: ClipboardCheck, permission: "administration.campussettings.view" },
    { label: "Admissions", to: "/admissions/desk", icon: UserPlus, permission: "admissions.applications.view" },
    { label: "People & Certificates", to: "/people/desk", icon: Users, permission: "people.members.view" },
    { label: "Batches & Programs", to: "/batches/desk", icon: Layers, permission: "batches.batches.view" },
    { label: "Staff & HR", to: "/staff/desk", icon: Briefcase, permission: "staff.leave.view" },
    { label: "Parent Desk", to: "/guardian-desk", icon: Users, permission: "parent.desk.view" },
  ] },
  { label: "Academic Control", icon: GraduationCap, entries: [
    { label: "Academics & Timetable", to: "/academics/desk", icon: CalendarDays, permission: "academics.timetable.manage" },
    { label: "Exams & Results", to: "/exams/desk", icon: GraduationCap, permission: "exams.schedule.manage" },
    { label: "Resources & Notices", to: "/resources/desk", icon: FolderOpen, permission: "resources.bookings.manage" },
  ] },
  { label: "Department Oversight", icon: Wallet, entries: [
    { label: "Finance", to: "/finance/dashboard", icon: Wallet, permission: "finance.reports.view" },
    { label: "Hostel", to: "/hostel/dashboard", icon: BedDouble, permission: "hostel.blocks.view" },
    { label: "Transport", to: "/transport/dashboard", icon: Bus, permission: "transport.routes.view" },
  ] },
  { label: "Campus Administration", icon: ShieldCheck, entries: [
    { label: "People & Access", to: "/administration/people-access", icon: Users, permission: "administration.rolematrix.manage" },
    { label: "Campus Settings", to: "/administration/desk", icon: Settings, permission: "administration.campussettings.view" },
    { label: "Institution", to: "/administration/institution", icon: Building2, permission: "administration.campussettings.edit" },
    { label: "Integrations", to: "/administration/trust-integrations", icon: ShieldCheck, permission: "administration.trust.manage" },
    { label: "Critical Overrides", to: "/administration/overrides", icon: ShieldAlert, permission: "administration.trust.manage" },
    { label: "Audit Logs", to: "/administration/audit-logs", icon: ScrollText, permission: "administration.auditlogs.view" },
    { label: "Plan & Usage", to: "/administration/plan-usage", icon: CreditCard, permission: "administration.plan.view" },
    { label: "My Profile", to: "/profile", icon: UserCog, permission: "administration.campussettings.view" },
  ] },
];

const toItems = (groups: readonly Group[], can: (p: PermissionKey) => boolean): SidebarItem[] => groups.flatMap((g) => {
  const children = g.entries.filter((e) => can(e.permission)).map((e) => ({ to: e.to, label: e.label, icon: e.icon }));
  return children.length ? [{ kind: "group" as const, label: g.label, icon: g.icon, children }] : [];
});

/** The SILEOS platform owner: four subscription pages and their own profile. */
const SUPERADMIN_PAGES: readonly Entry[] = [
  { label: "Subscription Dashboard", to: "/superadmin/dashboard", icon: LayoutDashboard, permission: "administration.plan.manage" },
  { label: "Plans & Entitlements", to: "/superadmin/subscriptions", icon: Layers, permission: "administration.plan.manage" },
  { label: "Connected Campus Admin", to: "/superadmin/campus-admins", icon: Users, permission: "administration.plan.manage" },
  { label: "Billing & Logs", to: "/superadmin/billing", icon: CreditCard, permission: "administration.plan.manage" },
  { label: "My Profile", to: "/profile", icon: UserCog, permission: "administration.campussettings.view" },
];

export const superadminSidebar = (can: (p: PermissionKey) => boolean): SidebarItem[] =>
  SUPERADMIN_PAGES.filter((e) => can(e.permission)).map((e) => ({ to: e.to, label: e.label, icon: e.icon }));

export function adminSidebar(can: (p: PermissionKey) => boolean): SidebarItem[] {
  return [{ to: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard }, ...toItems(GROUPS, can)];
}
