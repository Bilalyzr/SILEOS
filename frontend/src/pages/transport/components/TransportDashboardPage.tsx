/** /transport/dashboard (T5): strict 3-band DashboardCanvas — Band 1 header
 * + 4 KPIs, Band 2 occupancy bars + availability donut + spend trend,
 * Band 3 compliance & open-repair action strips. */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { transportService } from "@/services/transportService";
import {
  ActionStripCard,
  AnalyticsGrid,
  CanvasHeader,
  ChartTile,
  ColSpan,
  KpiStrip,
} from "@/components/analytics/DashboardCanvas";
import { ComparisonBarChart, DistributionDonutChart, TrendAreaChart } from "@/components/analytics";
import { CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import { transportKpis, complianceRows, openRepairs } from "./dashboard/transport-kpis";

const MONTH_PREFIX = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`;
};

export function TransportDashboardPage({ iid }: { iid: number }) {
  const vehicles = useQuery({
    queryKey: ["transport", "fleet-vehicles", iid],
    queryFn: () => transportService.vehicles(iid),
  });
  const routes = useQuery({
    queryKey: ["transport", "routes", iid],
    queryFn: () => transportService.routeDetails(iid),
  });
  const staff = useQuery({
    queryKey: ["transport", "fleet-staff", iid],
    queryFn: () => transportService.staff(iid),
  });
  const costs = useQuery({
    queryKey: ["transport", "fleet-costs", iid],
    queryFn: () => transportService.fleetCosts(iid),
  });
  const fuel = useQuery({
    queryKey: ["transport", "fuel-all", iid],
    queryFn: () => transportService.fuelLogsAll(iid),
  });
  const tickets = useQuery({
    queryKey: ["transport", "tickets", iid],
    queryFn: () => transportService.tickets(iid),
  });
  const incidents = useQuery({
    queryKey: ["transport", "incidents", iid],
    queryFn: () => transportService.incidents(iid, "open"),
  });

  const loading =
    vehicles.isLoading || routes.isLoading || costs.isLoading || fuel.isLoading;

  // Band 1 KPIs
  const monthPrefix = MONTH_PREFIX();
  const monthFuel = (fuel.data ?? [])
    .filter((l) => l.fueled_on.startsWith(monthPrefix))
    .reduce((s, l) => s + l.total_cost, 0);
  const monthMaint = (tickets.data ?? [])
    .filter((t) => (t.completed_date ?? t.scheduled_date ?? "").startsWith(monthPrefix))
    .reduce((s, t) => s + (t.actual_cost ?? t.estimated_cost ?? 0), 0);
  const kpis = useMemo(
    () => transportKpis(routes.data ?? [], vehicles.data ?? [], monthFuel, monthMaint),
    [routes.data, vehicles.data, monthFuel, monthMaint],
  );

  // Band 2 charts
  const occupancyData = useMemo(
    () =>
      (routes.data ?? [])
        .slice(0, 8)
        .map((r) => ({
          label: r.route_code || r.name.slice(0, 10),
          allocated: r.occupied,
          available: Math.max(0, r.capacity - r.occupied),
        })),
    [routes.data],
  );
  const availability = useMemo(() => {
    const vs = vehicles.data ?? [];
    return [
      { label: "Active", value: vs.filter((v) => v.status === "ACTIVE").length },
      { label: "In garage", value: vs.filter((v) => v.status === "UNDER_MAINTENANCE").length },
      { label: "Idle", value: vs.filter((v) => v.status === "IDLE").length },
    ].filter((d) => d.value > 0);
  }, [vehicles.data]);
  const activePct = useMemo(() => {
    const vs = vehicles.data ?? [];
    if (vs.length === 0) return 0;
    return Math.round((vs.filter((v) => v.status === "ACTIVE").length / vs.length) * 100);
  }, [vehicles.data]);

  // Monthly spend trend (last 6 months from fuel + maintenance dates)
  const spendTrend = useMemo(() => {
    const months: Record<string, number> = {};
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      months[`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`] = 0;
    }
    for (const l of fuel.data ?? []) {
      if (l.fueled_on.slice(0, 7) in months) months[l.fueled_on.slice(0, 7)] += l.total_cost;
    }
    for (const t of tickets.data ?? []) {
      const key = (t.completed_date ?? t.scheduled_date ?? "").slice(0, 7);
      if (key in months) months[key] += t.actual_cost ?? t.estimated_cost ?? 0;
    }
    const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return Object.entries(months).map(([m, value]) => ({
      label: `${names[Number(m.slice(5)) - 1]} '${m.slice(2, 4)}`,
      value: Math.round(value),
    }));
  }, [fuel.data, tickets.data]);

  if (loading) return <CampusOsLoading label="Loading transport operations" />;

  return (
    <div className="space-y-6 px-5 py-5">
      <CanvasHeader
        title="Transport Operations"
        subtitle="Fleet availability, seat utilization and costs across your campus routes."
        range="30D"
        cta={{ label: "Allocate rider", to: `/transport/allocation` }}
      />
      <KpiStrip items={kpis} loading={loading} />

      <AnalyticsGrid>
        <ColSpan span={8}>
          <ChartTile
            title="Route-wise seat occupancy"
            loading={routes.isFetching}
            empty={occupancyData.length === 0}
            emptyMessage="Create routes to see occupancy."
          >
            <ComparisonBarChart
              data={occupancyData}
              keyA="allocated"
              keyB="available"
              labelA="Allocated"
              labelB="Available"
            />
          </ChartTile>
        </ColSpan>
        <ColSpan span={4}>
          <ChartTile
            title="Fleet availability"
            loading={vehicles.isFetching}
            empty={availability.length === 0}
            emptyMessage="No vehicles registered."
          >
            <div className="relative">
              <DistributionDonutChart data={availability} colors={["#059669", "#dc2626", "#94a3b8"]} />
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-semibold tabular-nums text-ink-strong">{activePct}%</span>
                <span className="text-xs text-ink-500">active</span>
              </div>
            </div>
          </ChartTile>
        </ColSpan>
        <ColSpan span={12}>
          <ChartTile
            title="Fuel & maintenance spend — last 6 months"
            loading={fuel.isFetching || tickets.isFetching}
            empty={spendTrend.every((p) => p.value === 0)}
            emptyMessage="Log fuel entries and tickets to see the spend trend."
          >
            <TrendAreaChart data={spendTrend} color="#f97316" label="Spend (₹)" />
          </ChartTile>
        </ColSpan>
      </AnalyticsGrid>

      <div className="grid gap-6 lg:grid-cols-2">
        <ActionStripCard
          title="Compliance & licence alerts"
          items={complianceRows(vehicles.data ?? [], staff.data ?? [])}
          emptyMessage="All documents and licences are valid."
          viewAllTo="/transport/vehicles"
        />
        <ActionStripCard
          title="Active breakdowns & open repairs"
          items={openRepairs(tickets.data ?? [], incidents.data ?? [])}
          emptyMessage="No open repairs or breakdowns."
          viewAllTo="/transport/maintenance"
        />
      </div>

      <div className="flex gap-4 text-xs text-ink-400">
        <Link className="hover:text-ink-600" to="/transport/vehicles">Fleet & compliance →</Link>
        <Link className="hover:text-ink-600" to="/transport/trip-logs">Dispatch board →</Link>
        <Link className="hover:text-ink-600" to="/transport/maintenance">Fuel & maintenance →</Link>
      </div>
    </div>
  );
}
