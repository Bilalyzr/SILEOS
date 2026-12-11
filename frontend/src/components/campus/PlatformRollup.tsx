/**
 * PlatformRollup — the extra KPI band only the Campus superadmin sees on the
 * executive overview (Answers: "Superadmin gets extra KPIs according to the
 * access of platform-wide multi-campus rollup"). Self-gating: renders nothing
 * for every other account. Values come from the server-scoped
 * GET /institutions/platform/rollup (camp_superadmin-only).
 */
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/axios";
import { usePermission } from "@/auth/rbac/usePermission";
import { KpiStrip, type CanvasKpi } from "@/components/analytics/DashboardCanvas";

interface Rollup {
  campuses?: number;
  members?: number;
  students?: number;
  staff?: number;
  pending_invites?: number;
}

export function PlatformRollup() {
  const { role } = usePermission();
  const query = useQuery({
    queryKey: ["platform-rollup"],
    queryFn: () => api.get<Rollup>("/institutions/platform/rollup").then((r) => r.data),
    enabled: role === "superadmin",
    refetchOnWindowFocus: false,
  });

  if (role !== "superadmin") return null;
  const d = query.data ?? {};

  const items: CanvasKpi[] = [
    { label: "Campuses", value: d.campuses != null ? String(d.campuses) : "—" },
    { label: "Members", value: d.members != null ? String(d.members) : "—" },
    { label: "Students", value: d.students != null ? String(d.students) : "—" },
    { label: "Staff", value: d.staff != null ? String(d.staff) : "—" },
    { label: "Pending invites", value: d.pending_invites != null ? String(d.pending_invites) : "—" },
  ];

  return (
    <section className="space-y-2" aria-label="Platform-wide rollup" data-testid="platform-rollup">
      <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">
        Platform-wide · all campuses
      </p>
      <KpiStrip items={items} loading={query.isLoading} />
    </section>
  );
}
