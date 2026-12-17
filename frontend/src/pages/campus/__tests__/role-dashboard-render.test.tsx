import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { useAuthStore } from "@/store/auth";

const get = vi.hoisted(() => vi.fn());
vi.mock("@/api/axios", () => ({ api: { get } }));
vi.mock("@/api/institutions", () => ({ institutionApi: { list: async () => [{ id: 5, name: "Demo Campus" }] } }));
vi.mock("@/components/layout/CampusWorkspaceShell", () => ({ CampusWorkspaceShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

import { ExecutiveDashboard, FinanceDashboard } from "../CampusRoleDashboard";

// Shape returned by the live GET /institutions/5/dashboard?role=finance
const payload = {
  tiles: [
    { key: "collected", label: "Collected", value: "INR 408,750", detail: "", tone: "green" },
    { key: "net_surplus", label: "Net surplus", value: "INR 0", detail: "", tone: "neutral" },
    { key: "outstanding", label: "Outstanding", value: "INR 2,172,750", detail: "", tone: "neutral" },
    { key: "receipts_today", label: "Receipts today", value: "INR 0", detail: "", tone: "neutral" },
    { key: "cash_to_verify", label: "Cash to verify", value: "7", detail: "", tone: "neutral" },
  ],
  trends: [{ key: "collection", title: "Collection", points: [{ label: "1", value: 10 }] }],
  bars: [{ key: "aging", title: "Aging", items: [{ label: "Not yet due", value: 5 }] }],
  tables: [{ key: "top_overdue", title: "Top overdue", columns: ["Student", "Due"], rows: [["Asha", "100"]] }],
};

vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
afterEach(() => cleanup());

describe("finance dashboard", () => {
  it("shows the KPI values the backend returns and no legacy Overview link", async () => {
    useAuthStore.setState({ user: { id: 1, role: "camp_finance" } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
    get.mockResolvedValue({ data: payload });
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <FinanceDashboard />
        </QueryClientProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByText("INR 2,172,750")).toBeTruthy());
    expect(screen.getByText("INR 408,750")).toBeTruthy();
    expect(screen.getByText("Net surplus")).toBeTruthy();
    for (const t of ["Total collected", "Pending dues", "Today's collection", "Net surplus"]) expect(screen.getByText(t)).toBeTruthy();
    expect(screen.getAllByTestId("kpi-card")).toHaveLength(4);
    expect(document.querySelectorAll(".h-\\[240px\\]").length).toBeGreaterThanOrEqual(2);
    expect(document.body.textContent).not.toMatch(/NaN|undefined|null/);
    expect(document.body.innerHTML).not.toContain("/overview");
  });
});

describe("executive dashboard", () => {
  it("asks for the campus-wide view (no role param) and shows its KPIs and waiting decisions", async () => {
    useAuthStore.setState({ user: { id: 1, role: "camp_admin" } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
    get.mockClear();
    get.mockResolvedValue({ data: {
      tiles: [
        { key: "members", label: "Members", value: "54", detail: "24 students" },
        { key: "collection_rate", label: "Collection", value: "40%", detail: "" },
        { key: "outstanding", label: "Outstanding", value: "INR 2,172,750", detail: "" },
        { key: "attendance", label: "Attendance", value: "94%", detail: "" },
      ],
      trends: [], bars: [], tables: [], alerts: [{ key: "old_leave", tone: "amber", text: "2 leave requests waiting" }],
    } });
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <ExecutiveDashboard />
        </QueryClientProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByText("54")).toBeTruthy());
    expect(screen.getByText("94%")).toBeTruthy();
    expect(screen.getAllByText("2 leave requests waiting").length).toBeGreaterThan(0);
    expect(String(get.mock.calls[0][0])).not.toContain("role=");
  });
});

describe("dashboard failure is visible", () => {
  it("shows an inline error banner with the status and a Retry, not a blank page", async () => {
    useAuthStore.setState({ user: { id: 1, role: "camp_finance" } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
    get.mockRejectedValue({ response: { status: 500, data: { detail: "Internal server error" } } });
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <FinanceDashboard />
        </QueryClientProvider>
      </MemoryRouter>,
    );
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("HTTP 500");
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
  });
  it("shows zeros, not blanks, when the backend has no tiles", async () => {
    useAuthStore.setState({ user: { id: 1, role: "camp_finance" } as never, isAuthenticated: true, isLoading: false, hasResolvedAuth: true } as never);
    get.mockResolvedValue({ data: { tiles: [], trends: [], bars: [], tables: [] } });
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <FinanceDashboard />
        </QueryClientProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getAllByText("0").length).toBe(4));
    expect(screen.getAllByText("No transactions recorded for this period").length).toBeGreaterThan(0);
  });
});
