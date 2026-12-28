/** The Camp-Parent's six pages. The one list both parent sidebars are built from. */
import { BookOpen, GraduationCap, LayoutDashboard, MessageCircle, ShieldCheck, Wallet } from "lucide-react";
import type { SidebarItem } from "@/components/dashboard/DashboardSidebar";

export const PARENT_CAMPUS_NAV: SidebarItem[] = [
  { kind: "link", to: "/parent/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { kind: "link", to: "/parent/academics", label: "Attendance & Academics", icon: BookOpen },
  { kind: "link", to: "/parent/exams", label: "Exams & Progress", icon: GraduationCap },
  { kind: "link", to: "/parent/fees", label: "Fees & Payments", icon: Wallet },
  { kind: "link", to: "/parent/safety", label: "Hostel & Transport", icon: ShieldCheck },
  { kind: "link", to: "/parent/communication", label: "PTM & Notices", icon: MessageCircle },
];
