import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { useAuthStore } from "@/store/auth";

const hostel = vi.hoisted(() => ({ dashboard: vi.fn() }));
const transport = vi.hoisted(() => ({
  vehicles: vi.fn(), routeDetails: vi.fn(), staff: vi.fn(), fleetCosts: vi.fn(), fuelLogsAll: vi.fn(), tickets: vi.fn(), incidents: vi.fn(),
}));
vi.mock("@/api/institutions", () => ({
  institutionApi: { list: async () => [{ id: 5, name: "Demo Campus" }], overview: async () => ({ institution: { name: "Demo Campus" } }) },
}));
vi.mock("@/api/campus-hostel", async (original) => ({ ...(await original<typeof import("@/api/campus-hostel")>()), hostelApi: hostel }));
vi.mock("@/services/transportService", async (original) => ({ ...(await original<typeof import("@/services/transportService")>()), transportService: transport }));
vi.mock("@/components/layout/CampusWorkspaceShell", () => ({ CampusWorkspaceShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

import { HostelDashboard } from "@/pages/hostel/Dashboard";
import { TransportDashboard } from "../TransportWorkspace";

const as = (role: string) => useAuthStore.setState({ user: { id: 1, role } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
const wrap = (node: React.ReactNode) => render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{node}</QueryClientProvider></MemoryRouter>);
const noBadText = () => { const t = document.body.textContent ?? ""; expect(t).not.toMatch(/NaN|undefined|null/); };
afterEach(() => cleanup());

describe("/hostel/dashboard", () => {
  it("renders the 4 KPI titles with real values and framed charts", async () => {
    as("camp_warden");
    hostel.dashboard.mockResolvedValue({
      as_of: "2026-12-17", days: 7,
      occupancy: { occupied: 15, beds: 35, pct: 42.9, available: 20, maintenance: 0, reserved: 0 },
      roll_call: { present_pct: 96.2, present: 400, answerable: 416, unexcused: 4, sessions: 3 },
      outings: { out: 2, overdue: 1, pending: 1 },
      maintenance: { open: 3, urgent: 1 },
      blocks: [{ name: "Block A", occupied: 10, available: 2, maintenance: 1, reserved: 0 }],
      trend: [{ label: "14 Dec", roll_call_pct: 96, dinner_plates: 300 }],
      pass_queue: [], pass_queue_total: 0, tickets: [], tickets_total: 0,
    });
    wrap(<HostelDashboard />);
    await waitFor(() => expect(screen.getByText("42.9%")).toBeTruthy());
    expect(screen.getAllByTestId("kpi-card")).toHaveLength(4);
    for (const v of ["96.2% Present", "2 Out", "3 Open"]) expect(screen.getByText(v)).toBeTruthy();
    expect(document.querySelectorAll(".h-\\[240px\\]").length).toBeGreaterThanOrEqual(3);
    expect(document.querySelectorAll(".recharts-responsive-container").length).toBeGreaterThanOrEqual(3);
    noBadText();
  });
  it("shows zeros and empty states, never NaN, on a campus with no hostel data", async () => {
    as("camp_warden");
    hostel.dashboard.mockResolvedValue({
      as_of: "2026-12-17", days: 7,
      occupancy: { occupied: 0, beds: 0, pct: null, available: 0, maintenance: 0, reserved: 0 },
      roll_call: { present_pct: null, present: 0, answerable: 0, unexcused: 0, sessions: 0 },
      outings: { out: 0, overdue: 0, pending: 0 }, maintenance: { open: 0, urgent: 0 },
      blocks: [], trend: [], pass_queue: [], pass_queue_total: 0, tickets: [], tickets_total: 0,
    });
    wrap(<HostelDashboard />);
    await waitFor(() => expect(screen.getAllByTestId("kpi-card")).toHaveLength(4));
    await waitFor(() => expect(screen.getByText("No beds yet. Add blocks and rooms first.")).toBeTruthy());
    noBadText();
  });
});

describe("/transport/dashboard", () => {
  it("renders the 4 KPI titles with formatted values and framed charts", async () => {
    as("camp_manager");
    transport.vehicles.mockResolvedValue([{ id: 1, reg_number: "TN-01", status: "ACTIVE", documents: [] }]);
    transport.routeDetails.mockResolvedValue([{ id: 1, name: "Route 1", route_code: "R1", capacity: 50, occupied: 6, stops: [] }]);
    transport.staff.mockResolvedValue([]);
    transport.fleetCosts.mockResolvedValue([]);
    transport.fuelLogsAll.mockResolvedValue([{ fueled_on: new Date().toISOString().slice(0, 10), total_cost: 5000 }]);
    transport.tickets.mockResolvedValue([]);
    transport.incidents.mockResolvedValue([]);
    wrap(<TransportDashboard />);
    await waitFor(() => expect(screen.getByText("1 / 1")).toBeTruthy());
    for (const t of ["Active fleet", "Seat utilization", "Compliance alerts", "Monthly fleet cost"]) expect(screen.getByText(t)).toBeTruthy();
    expect(screen.getByText("12.0%")).toBeTruthy();
    expect(screen.getAllByTestId("kpi-card")).toHaveLength(4);
    expect(document.querySelectorAll(".h-\\[240px\\]").length).toBeGreaterThanOrEqual(3);
    noBadText();
  });
  it("shows an error banner, not a blank page, when a call fails", async () => {
    as("camp_manager");
    transport.vehicles.mockRejectedValue({ response: { status: 500, data: { detail: "Internal server error" } } });
    transport.routeDetails.mockResolvedValue([]); transport.staff.mockResolvedValue([]); transport.fleetCosts.mockResolvedValue([]);
    transport.fuelLogsAll.mockResolvedValue([]); transport.tickets.mockResolvedValue([]); transport.incidents.mockResolvedValue([]);
    wrap(<TransportDashboard />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("HTTP 500");
  });
});
