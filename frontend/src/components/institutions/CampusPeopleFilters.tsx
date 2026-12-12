import { useMemo } from "react";
import type { ReactNode } from "react";
import type { InstitutionMember } from "@/api/institutions";
import { useUrlFilters } from "@/hooks/use-url-filters";
import { campRoleLabel } from "@/utils/camp-roles";
import { CampusFilterBar, type FilterControl } from "./CampusFilterBar";
import { CampusSavedViews } from "./CampusSavedViews";

const DEFAULTS = { q: "", role: "", status: "" };

/** The People list's search, role and status filters, kept in the URL and saveable as views. */
export function CampusPeopleFilters({
  institutionId,
  members,
  canShare,
  children,
}: {
  institutionId: number;
  members: InstitutionMember[];
  canShare: boolean;
  children: (rows: InstitutionMember[]) => ReactNode;
}) {
  const filters = useUrlFilters(DEFAULTS);
  const controls = useMemo<FilterControl[]>(() => {
    const roles = Array.from(new Set(members.map((m) => m.role))).sort();
    const statuses = Array.from(new Set(members.map((m) => m.status))).sort();
    return [
      { kind: "search", key: "q", label: "Search people", placeholder: "Name or email" },
      { kind: "select", key: "role", label: "Role", options: [{ value: "", label: "Any role" }, ...roles.map((r) => ({ value: r, label: campRoleLabel(r) }))] },
      { kind: "select", key: "status", label: "Status", options: [{ value: "", label: "Any status" }, ...statuses.map((s) => ({ value: s, label: s }))] },
    ];
  }, [members]);
  const { q, role, status } = filters.values;
  const rows = useMemo(() => {
    const needle = q.toLowerCase();
    return members.filter(
      (m) => (!role || m.role === role) && (!status || m.status === status) && (!needle || `${m.name || ""} ${m.email || ""}`.toLowerCase().includes(needle)),
    );
  }, [members, q, role, status]);
  return (
    <>
      <CampusFilterBar
        controls={controls}
        values={filters.values}
        defaults={DEFAULTS}
        onChange={filters.set}
        onClear={filters.clear}
        actions={<CampusSavedViews institutionId={institutionId} page="people" values={filters.values} defaults={DEFAULTS} onApply={filters.set} canShare={canShare} />}
        shown={rows.length}
        total={members.length}
        noun="people"
      />
      {children(rows)}
    </>
  );
}
