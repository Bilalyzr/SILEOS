import type { LucideIcon } from "lucide-react";
import type { SidebarItem } from "@/components/dashboard/DashboardSidebar";
import {
  BookOpen,
  GraduationCap,
  Layers,
  Settings,
  Users,
  Wrench,
} from "lucide-react";

export interface CampusSection {
  key: string;
  label: string;
  icon: LucideIcon;
}

type Layout = { key: string; label?: string }[];
type Group = { label: string; icon: LucideIcon; items: Layout };
type RoleLayout = { top: Layout; groups: Group[]; after?: Layout };

const OVERVIEW: Layout = [{ key: "overview" }, { key: "today" }, { key: "daily" }];

/** Own sidebar per institution role (docs/CAMPUS_ROLE_PERMISSIONS_PLAN.md). */
const LAYOUTS: Record<string, RoleLayout> = {
  student: {
    top: OVERVIEW,
    groups: [
      {
        label: "My learning",
        icon: GraduationCap,
        items: [
          { key: "courses", label: "My courses" },
          { key: "batches", label: "My batches" },
          { key: "reports", label: "My progress" },
          { key: "academics", label: "Timetable & calendar" },
          { key: "exams", label: "My exams" },
        ],
      },
      {
        label: "My services",
        icon: Wrench,
        items: [
          { key: "finance", label: "My fees" },
          { key: "transport", label: "My transport" },
          { key: "hostel", label: "My hostel" },
        ],
      },
    ],
    after: [{ key: "resources" }],
  },
  teacher: {
    top: OVERVIEW,
    groups: [
      {
        label: "Teaching",
        icon: GraduationCap,
        items: [
          { key: "batches", label: "My batches" },
          { key: "courses" },
          { key: "reports", label: "Student progress" },
          { key: "academics" },
          { key: "exams" },
        ],
      },
      {
        label: "Campus",
        icon: Users,
        items: [
          { key: "students", label: "My students" },
          { key: "people", label: "Students & staff" },
          { key: "staff", label: "My leave & duty" },
          { key: "transport" },
          { key: "hostel" },
        ],
      },
    ],
    after: [{ key: "resources" }],
  },
  parent: {
    top: OVERVIEW,
    groups: [
      {
        label: "Family",
        icon: Users,
        items: [{ key: "students", label: "My children" }],
      },
    ],
  },
  manager: {
    top: OVERVIEW,
    groups: [
      {
        label: "People",
        icon: Users,
        items: [
          { key: "admissions" },
          { key: "people" },
          { key: "batches" },
          { key: "staff" },
        ],
      },
      {
        label: "Academics",
        icon: BookOpen,
        items: [
          { key: "courses" },
          { key: "academics" },
          { key: "exams" },
          { key: "reports" },
        ],
      },
      {
        label: "Services",
        icon: Layers,
        items: [
          { key: "finance" },
          { key: "transport" },
          { key: "hostel" },
          { key: "resources" },
        ],
      },
      {
        label: "Administration",
        icon: Settings,
        items: [{ key: "plan" }, { key: "settings" }, { key: "trust" }],
      },
    ],
  },
  // Service roles (docs/CAMPUS_OS_IMPLEMENTATION_PLAN.md phases 3 to 5).
  finance: {
    top: OVERVIEW,
    groups: [
      {
        label: "Finance",
        icon: Layers,
        items: [
          { key: "finance", label: "Fees & payments" },
          { key: "hostel", label: "Hostel fees" },
        ],
      },
    ],
    after: [{ key: "resources" }],
  },
  warden: {
    top: OVERVIEW,
    groups: [
      {
        label: "Hostel",
        icon: Wrench,
        items: [{ key: "hostel", label: "Blocks, rooms & passes" }],
      },
    ],
    after: [{ key: "resources" }],
  },
  transport: {
    top: OVERVIEW,
    groups: [
      {
        label: "Transport",
        icon: Users,
        items: [{ key: "transport", label: "Routes & boarding" }],
      },
    ],
    after: [{ key: "resources" }],
  },
  // The operations manager: the manager layout minus Settings/Plan/Trust —
  // mirrored by sectionsForRole("manager") in pages/institutions.tsx.
  operations: {
    top: OVERVIEW,
    groups: [
      {
        label: "People",
        icon: Users,
        items: [
          { key: "admissions" },
          { key: "people" },
          { key: "students", label: "My students" },
          { key: "batches" },
          { key: "staff" },
        ],
      },
      {
        label: "Academics",
        icon: BookOpen,
        items: [
          { key: "courses" },
          { key: "academics" },
          { key: "exams" },
          { key: "reports" },
        ],
      },
      {
        label: "Services",
        icon: Layers,
        items: [
          { key: "finance" },
          { key: "transport" },
          { key: "hostel" },
          { key: "resources" },
        ],
      },
    ],
  },
};

export function layoutFor(role?: string): RoleLayout {
  if (role === "owner" || role === "admin") return LAYOUTS.manager;
  if (role === "manager") return LAYOUTS.operations;
  return LAYOUTS[role || ""] || LAYOUTS.student;
}

/** Sidebar for one institution: only pages the role may open, grouped per role. */
export function campusNav(
  role: string | undefined,
  sections: CampusSection[],
  base: string,
): SidebarItem[] {
  const byKey = new Map(sections.map((s) => [s.key, s]));
  const used = new Set<string>();
  const link = (e: { key: string; label?: string }) => {
    const s = byKey.get(e.key);
    if (!s || used.has(e.key)) return null;
    used.add(e.key);
    return { to: `${base}/${e.key}`, label: e.label || s.label, icon: s.icon };
  };
  const links = (l: Layout) =>
    l.map(link).filter((x): x is NonNullable<ReturnType<typeof link>> => !!x);
  const layout = layoutFor(role);
  const items: SidebarItem[] = [...links(layout.top)];
  for (const g of layout.groups) {
    const children = links(g.items);
    if (children.length)
      items.push({ kind: "group", label: g.label, icon: g.icon, children });
  }
  items.push(...links(layout.after || []));
  // Anything a role may open but the layout forgot is still reachable.
  items.push(...links(sections.map((s) => ({ key: s.key }))));
  return items;
}

