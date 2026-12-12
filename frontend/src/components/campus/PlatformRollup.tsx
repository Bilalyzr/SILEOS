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
  active_7d?: number;
  plan_requests?: number;
  near_limit_count?: number;
  /** Campuses at 90% or more of their plan's member limit, fullest first (at most five). */
  near_limit?: { id: number; name: string; plan: string; members: number; limit: number; rate: number }[];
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
    { label: "Active this week", value: d.active_7d != null ? String(d.active_7d) : "—" },
    { label: "Plan requests", value: d.plan_requests != null ? String(d.plan_requests) : "—" },
    { label: "Near plan limit", value: d.near_limit_count != null ? String(d.near_limit_count) : "—" },
  ];

  return (
    <section className="space-y-2" aria-label="Platform-wide rollup" data-testid="platform-rollup">
      <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">
        Platform-wide · all campuses
      </p>
      {/* The strip draws four at a time, so the rollup is two rows: who is on the platform, then what needs attention. */}
      <KpiStrip items={items.slice(0, 4)} loading={query.isLoading} />
      <KpiStrip items={items.slice(4)} loading={query.isLoading} />
      {!!d.near_limit?.length && (
        <ul className="space-y-1 text-sm" aria-label="Campuses near their plan limit">
          {d.near_limit.map((campus) => (
            <li key={campus.id}>
              <strong>{campus.name}</strong> · {campus.members} of {campus.limit} members on the {campus.plan} plan ({campus.rate}%)
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
