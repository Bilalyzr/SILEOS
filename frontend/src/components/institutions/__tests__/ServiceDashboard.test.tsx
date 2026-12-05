import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ServiceDashboard as Data } from "@/api/campus-dashboard";

const api = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/api/campus-dashboard", () => ({ campusDashboardApi: api }));
import { ServiceDashboard } from "../ServiceDashboard";

afterEach(cleanup);

const data: Data = {
  role: "warden",
  preview: false,
  as_of: "2026-12-05",
  tiles: [
    { key: "pending_passes", label: "Passes waiting", value: "3", detail: "Awaiting a decision", tone: "amber" },
    { key: "occupancy", label: "Occupancy", value: "50%", detail: "10 of 20 beds in use", tone: "neutral" },
  ],
  bars: [{ key: "b", title: "Beds in use by block", unit: "beds", items: [{ label: "Block A", value: 10, max: 20, mine: true }] }],
  tables: [
    { key: "t", title: "Passes waiting for a decision", columns: ["Student", "Reason"], rows: [["Asha", "Family visit"]], href: "hostel", empty: "No passes are waiting." },
  ],
};

const mount = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <ServiceDashboard institutionId={3} base="/institutions/3" />
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe("service dashboard", () => {
  it("draws tiles, bars with capacity, and a table that links to the page", async () => {
    api.get.mockResolvedValue(data);
    mount();
    expect(await screen.findByText("Passes waiting")).toBeTruthy();
    expect(screen.getByText("50%")).toBeTruthy();
    expect(screen.getByText("10 / 20")).toBeTruthy();
    expect(screen.getByText(/yours/)).toBeTruthy();
    expect(screen.getByText("Asha")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open" }).getAttribute("href")).toBe("/institutions/3/hostel");
    expect(api.get).toHaveBeenCalledWith(3, undefined);
  });
  it("says when a table is empty", async () => {
    api.get.mockResolvedValue({ ...data, tables: [{ ...data.tables[0], rows: [] }] });
    mount();
    expect(await screen.findByText("No passes are waiting.")).toBeTruthy();
  });
  it("offers a retry when the dashboard cannot load", async () => {
    api.get.mockRejectedValue(new Error("offline"));
    mount();
    await waitFor(() => expect(screen.getByText("The dashboard couldn’t be loaded.")).toBeTruthy());
  });
});
