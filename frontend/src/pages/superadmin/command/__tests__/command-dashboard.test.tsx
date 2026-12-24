import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { governanceApi } from "@/api/governance";
import { useAuthStore } from "@/store/auth";
import type { SuperadminDashboard } from "@/types/governance";
import { buildKpis } from "../kpis";
import { SuperadminHome } from "../SuperadminHome";

vi.mock("recharts", async (original) => ({
  ...(await original<typeof import("recharts")>()),
  ResponsiveContainer: ({ height }: { height: number }) => <div data-testid="chart" data-height={height} />,
}));
vi.mock("@/api/governance", () => ({ governanceApi: { dashboard: vi.fn() } }));
vi.mock("@/components/layout/CampusWorkspaceShell", () => ({ CampusWorkspaceShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("@/pages/campus/workspace-helpers", () => ({ useWorkspace: () => ({ ws: { institutionId: 1, institutionName: "Main" }, loading: false }) }));

const DATA: SuperadminDashboard = {
  range: "30d",
  kpis: { users: { active: 1954, seats: 2700, seatPct: 72.4, seenInPeriod: 310 },
    collection: { collected: 14800000, expense: 12980000, net: 1820000, collectionRatePct: 78.4 },
    security: { healthPct: 100, failedLogins: 3, cacheOk: true }, queue: { critical: 2, integrations: 1, quota: 1, failedOverrides: 0 } },
  trend: [{ label: "01 Dec", revenue: 100, expense: 40, activeUsers: 5 }],
  capacity: { seatPct: 72.4, slices: [{ label: "Students", value: 1800 }, { label: "Other members", value: 154 }, { label: "Free seats", value: 746 }], quota: [] },
  moduleActivity: [{ module: "AUTH", events: 4 }], events: [], alerts: [],
};
const ZERO: SuperadminDashboard = { ...DATA,
  kpis: { users: { active: 0, seats: 0, seatPct: 0, seenInPeriod: 0 }, collection: { collected: 0, expense: 0, net: 0, collectionRatePct: 0 },
    security: { healthPct: 0, failedLogins: 0, cacheOk: false }, queue: { critical: 0, integrations: 0, quota: 0, failedOverrides: 0 } },
  trend: [], capacity: { seatPct: 0, slices: [], quota: [] }, moduleActivity: [] };

const page = (role: string) => {
  useAuthStore.setState({ user: { id: 1, role } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter><SuperadminHome lms={<p>lms page</p>} /></MemoryRouter></QueryClientProvider>);
};
const bad = /NaN|undefined|null/;

beforeEach(() => { vi.mocked(governanceApi.dashboard).mockReset().mockResolvedValue(DATA); });
afterEach(() => { cleanup(); useAuthStore.setState({ user: null } as never); });

describe("command dashboard", () => {
  it("shows four formatted KPIs and three 240px charts", async () => {
    page("camp_superadmin");
    expect(await screen.findByText("1,954 / 2,700")).toBeInTheDocument();
    expect(screen.getAllByTestId("kpi-card")).toHaveLength(4);
    expect(screen.getByText("₹1.5Cr")).toBeInTheDocument();
    expect(screen.getByText("100% Healthy")).toBeInTheDocument();
    expect(screen.getByText("2 Critical")).toBeInTheDocument();
    const charts = screen.getAllByTestId("chart");
    expect(charts).toHaveLength(3);
    for (const chart of charts) expect(chart).toHaveAttribute("data-height", "240");
    expect(document.body.textContent).not.toMatch(bad);
  });

  it("offers to create a new campus", async () => {
    page("camp_superadmin");
    expect((await screen.findByRole("link", { name: /New campus/ })).getAttribute("href")).toBe("/institutions?new=1");
  });

  it("renders zeros and empty states, never blanks", async () => {
    vi.mocked(governanceApi.dashboard).mockResolvedValue(ZERO);
    page("camp_superadmin");
    expect(await screen.findByText("0 / 0")).toBeInTheDocument();
    expect(screen.getByText("₹0")).toBeInTheDocument();
    expect(screen.getByText("0% Degraded")).toBeInTheDocument();
    expect(screen.queryAllByTestId("chart")).toHaveLength(0);
    expect(document.body.textContent).not.toMatch(bad);
    for (const kpi of buildKpis(undefined, "fy")) expect(`${String(kpi.value)} ${kpi.detail}`).not.toMatch(bad);
  });

  it("says so when the request fails", async () => {
    vi.mocked(governanceApi.dashboard).mockImplementation(async () => { throw new Error("boom"); });
    page("camp_superadmin");
    expect(await screen.findByRole("alert")).toHaveTextContent("boom");
  });

  it.each(["camp_admin", "camp_teacher", "camp_student", "camp_finance", "camp_warden", "camp_manager"])("refuses %s", async (role) => {
    page(role);
    expect(await screen.findByTestId("access-denied")).toBeInTheDocument();
    expect(governanceApi.dashboard).toHaveBeenCalledTimes(0);
  });

  it.each(["superadmin", "admin", "instructor"])("leaves the LMS role %s to the LMS page", async (role) => {
    page(role);
    await waitFor(() => expect(screen.getByText("lms page")).toBeInTheDocument());
  });
});
