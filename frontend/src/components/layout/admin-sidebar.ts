/**
 * The campus admin and Superadmin sidebar: a Dashboard link, then four named groups.
 * The Administration group (People & Access, Plan & Usage, Trust & Integrations, Audit Logs) is built only from the
 * permission keys the Superadmin alone holds, so an admin never sees it and the same keys refuse a direct URL (403).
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
  { label: "Settings", icon: Settings, entries: [
    { label: "Campus Settings", to: "/administration/desk", icon: Settings, permission: "administration.campussettings.view" },
    { label: "My Profile", to: "/profile", icon: UserCog, permission: "administration.campussettings.view" },
  ] },
  { label: "Administration", icon: ShieldCheck, entries: [
    { label: "People & Access", to: "/administration/people-access", icon: Users, permission: "administration.rolematrix.manage" },
    { label: "Plan & Usage", to: "/administration/plan-usage", icon: CreditCard, permission: "administration.plan.manage" },
    { label: "Institution", to: "/administration/institution", icon: Building2, permission: "administration.plan.manage" },
    { label: "Trust & Integrations", to: "/administration/trust-integrations", icon: ShieldCheck, permission: "administration.trust.manage" },
    { label: "Critical Overrides", to: "/administration/overrides", icon: ShieldAlert, permission: "administration.trust.manage" },
    { label: "Audit Logs", to: "/administration/audit-logs", icon: ScrollText, permission: "administration.auditlogs.view" },
  ] },
];

const pick = (label: string): Entry => GROUPS.flatMap((g) => g.entries).find((e) => e.label === label)!;
const as = (label: string, from: string): Entry => ({ ...pick(from), label });

/** The Superadmin's menu: command first, then governance, then every operational workspace in one collapsible group. */
const SUPERADMIN_GROUPS: readonly Group[] = [
  { label: "Command", icon: LayoutDashboard, entries: [
    { label: "Command Dashboard", to: "/superadmin/dashboard", icon: LayoutDashboard, permission: "administration.plan.manage" },
    { label: "Executive Campus View", to: "/executive/dashboard", icon: GraduationCap, permission: "administration.campussettings.view" },
  ] },
  { label: "Administration", icon: ShieldCheck, entries: [
    pick("People & Access"), pick("Plan & Usage"), pick("Trust & Integrations"), as("System Audit Logs", "Audit Logs"),
    pick("Critical Overrides"), as("Institution Master", "Institution"),
  ] },
  { label: "Operational Workspaces", icon: Layers, entries: [
    as("Approvals", "Approvals Hub"), pick("Admissions"), as("People", "People & Certificates"), as("Batches", "Batches & Programs"),
    as("Staff", "Staff & HR"), as("Academics", "Academics & Timetable"), as("Exams", "Exams & Results"), pick("Finance"), pick("Hostel"),
    pick("Transport"), as("Resources", "Resources & Notices"), pick("Campus Settings"),
  ] },
  { label: "Account", icon: UserCog, entries: [pick("My Profile")] },
];

const toItems = (groups: readonly Group[], can: (p: PermissionKey) => boolean): SidebarItem[] => groups.flatMap((g) => {
  const children = g.entries.filter((e) => can(e.permission)).map((e) => ({ to: e.to, label: e.label, icon: e.icon }));
  return children.length ? [{ kind: "group" as const, label: g.label, icon: g.icon, children }] : [];
});

export const superadminSidebar = (can: (p: PermissionKey) => boolean): SidebarItem[] => toItems(SUPERADMIN_GROUPS, can);

export function adminSidebar(can: (p: PermissionKey) => boolean): SidebarItem[] {
  return [{ to: "/executive/dashboard", label: "Dashboard", icon: LayoutDashboard }, ...toItems(GROUPS, can)];
}
