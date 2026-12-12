import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ServiceDashboard as Data } from "@/api/campus-dashboard";

const api = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/api/campus-dashboard", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/campus-dashboard")>()), campusDashboardApi: api }));
import { RoleDashboard } from "../RoleDashboard";

afterEach(cleanup);
beforeEach(() => {
  api.get.mockReset();
});

const data: Data = {
  role: "warden",
  preview: false,
  days: 30,
  as_of: "2026-12-05",
  tiles: [
    { key: "pending_passes", label: "Passes waiting", value: "3", detail: "Awaiting a decision", tone: "amber" },
    { key: "rate", label: "Fee collection", value: "17%", detail: "500 of 3,000", tone: "neutral", progress: 17 },
  ],
  bars: [{ key: "b", title: "Beds in use by block", unit: "beds", items: [{ label: "Block A", value: 10, max: 20, mine: true }] }],
  trends: [{ key: "t", title: "Fees collected, last 30 days", unit: "INR", points: [{ label: "01 Dec", value: 0 }, { label: "02 Dec", value: 500 }] }],
  funnels: [{ key: "f", title: "Admissions pipeline", steps: [{ label: "Applications", value: 10 }, { label: "Enrolled", value: 4 }] }],
  tables: [{ key: "t", title: "Passes waiting for a decision", columns: ["Student", "Reason"], rows: [["Asha", "Family visit"]], href: "hostel", empty: "No passes are waiting." }],
};

const mount = (role = "teacher", url = "/institutions/3") =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[url]}>
        <RoleDashboard institutionId={3} base="/institutions/3" role={role} />
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe("role dashboard", () => {
  it("draws tiles with a gauge, a trend, a funnel, capacity bars and a linked table", async () => {
    api.get.mockResolvedValue(data);
    mount();
    expect(await screen.findByText("Passes waiting")).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: "Fee collection" }).getAttribute("aria-valuenow")).toBe("17");
    expect(screen.getByRole("img", { name: /Fees collected, last 30 days: 500 INR in total/ })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Enrolled: 4" })).toBeTruthy();
    expect(screen.getByText("10 / 20")).toBeTruthy();
    expect(screen.getByText(/yours/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open" }).getAttribute("href")).toBe("/institutions/3/hostel");
    expect(api.get).toHaveBeenCalledWith(3, { role: undefined, days: 30, studentUserId: undefined, compare: false });
  });

  it("asks again when the period changes", async () => {
    api.get.mockResolvedValue(data);
    mount();
    await screen.findByText("Passes waiting");
    fireEvent.change(screen.getByLabelText("Period"), { target: { value: "90" } });
    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith(3, { role: undefined, days: 90, studentUserId: undefined, compare: false }));
  });

  it("offers the finance, hostel and transport previews to owner and admin only", async () => {
    api.get.mockResolvedValue(data);
    mount("owner");
    await screen.findByText("Passes waiting");
    fireEvent.click(screen.getByRole("tab", { name: "Finance" }));
    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith(3, { role: "finance", days: 30, studentUserId: undefined, compare: false }));
    cleanup();
    mount("teacher");
    await screen.findByText("Passes waiting");
    expect(screen.queryByRole("tab", { name: "Finance" })).toBeNull();
  });

  it("lets a guardian switch between linked children", async () => {
    api.get.mockResolvedValue({ ...data, children: [{ user_id: 7, name: "Asha" }, { user_id: 8, name: "Ravi" }], child: 7 });
    mount("parent");
    await screen.findByText("Passes waiting");
    fireEvent.change(screen.getByLabelText("Student"), { target: { value: "8" } });
    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith(3, { role: undefined, days: 30, studentUserId: 8, compare: false }));
  });

  it("shows the message for a guardian with no linked student", async () => {
    api.get.mockResolvedValue({ ...data, tiles: [], bars: [], trends: [], funnels: [], tables: [], children: [], child: null, empty: "No student is linked to your account yet." });
    mount("parent");
    expect(await screen.findByText("No student is linked to your account yet.")).toBeTruthy();
  });

  it("says when a table is empty", async () => {
    api.get.mockResolvedValue({ ...data, tables: [{ ...data.tables[0], rows: [] }] });
    mount();
    expect(await screen.findByText("No passes are waiting.")).toBeTruthy();
  });

  it("offers a retry when the dashboard cannot load", async () => {
    api.get.mockRejectedValue(new Error("offline"));
    mount();
    expect((await screen.findByRole("alert")).textContent).toContain("The dashboard couldn’t be loaded.");
  });

  it("opens on the period and view in the link, shows them as chips and clears them", async () => {
    api.get.mockResolvedValue(data);
    mount("owner", "/institutions/3?period=90&view=finance");
    await screen.findByText("Passes waiting");
    expect(api.get).toHaveBeenCalledWith(3, { role: "finance", days: 90, studentUserId: undefined, compare: false });
    expect((screen.getByLabelText("Period") as HTMLSelectElement).value).toBe("90");
    fireEvent.click(screen.getByRole("button", { name: "Remove filter Period: Last 90 days" }));
    await waitFor(() => expect((screen.getByLabelText("Period") as HTMLSelectElement).value).toBe("30"));
    expect(screen.queryByRole("button", { name: /Remove filter/ })).toBeNull();
  });
  it("ignores a period the server would refuse", async () => {
    api.get.mockResolvedValue(data);
    mount("teacher", "/institutions/3?period=5");
    await screen.findByText("Passes waiting");
    expect((screen.getByLabelText("Period") as HTMLSelectElement).value).toBe("30");
  });

  it("lists what needs doing first, each as a link, and makes a tile a link when the server gives it a page", async () => {
    api.get.mockResolvedValue({
      ...data,
      tiles: [{ key: "overdue_returns", label: "Overdue returns", value: "2", detail: "Past the time", tone: "red", href: "hostel?tab=passes&status=approved" }, data.tiles[0]],
      alerts: [
        { key: "late_returns", tone: "red", text: "2 students not back after the time on their pass", href: "hostel?tab=passes&status=approved" },
        { key: "old_dues", tone: "amber", text: "INR 9,000 has been overdue for more than 60 days", href: "finance?age=over_60" },
      ],
    });
    mount("warden");
    const region = await screen.findByRole("region", { name: "Needs your attention" });
    const links = Array.from(region.querySelectorAll("a"));
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/institutions/3/hostel?tab=passes&status=approved", "/institutions/3/finance?age=over_60"]);
    expect(region.querySelector("li")?.getAttribute("data-tone")).toBe("red");
    const tile = screen.getByRole("link", { name: /Overdue returns: 2/ });
    expect(tile.getAttribute("href")).toBe("/institutions/3/hostel?tab=passes&status=approved");
    expect(tile.querySelector("[data-tone='danger']")).toBeTruthy();
    // A tile without a page stays a plain tile.
    expect(screen.queryByRole("link", { name: /Passes waiting/ })).toBeNull();
  });
  it("draws no alert strip when there is nothing to do", async () => {
    api.get.mockResolvedValue({ ...data, alerts: [] });
    mount("warden");
    await screen.findByText("Passes waiting");
    expect(screen.queryByRole("region", { name: "Needs your attention" })).toBeNull();
  });

  it("compares with the previous period only when asked, drawing both and showing the change", async () => {
    api.get.mockResolvedValue({
      ...data,
      compare: true,
      trends: [{ key: "t", title: "Fees collected, last 30 days", unit: "INR", points: [{ label: "01 Dec", value: 0 }, { label: "02 Dec", value: 500 }], previous: [100, 200], total: 500, previous_total: 300 }],
      tiles: [{ key: "attendance", label: "Attendance", value: "90%", detail: "", tone: "neutral", delta: { value: 4, text: "+4 points vs the previous 30 days", good: true } }],
    });
    mount("owner", "/institutions/3?compare=previous");
    expect(await screen.findByText("+4 points vs the previous 30 days")).toBeTruthy();
    expect(screen.getByTestId("previous-period")).toBeTruthy();
    expect(screen.getByText("Previous period: 300 (+67%)")).toBeTruthy();
    expect(api.get).toHaveBeenCalledWith(3, expect.objectContaining({ compare: true }));
    expect((screen.getByLabelText("Compare") as HTMLSelectElement).value).toBe("previous");
  });
  it("offers no compare control on a dashboard with no trend", async () => {
    api.get.mockResolvedValue({ ...data, trends: [] });
    mount("warden");
    await screen.findByText("Passes waiting");
    expect(screen.queryByLabelText("Compare")).toBeNull();
  });

  it("asks for the dates of a custom range, and for nothing until both are filled in", async () => {
    api.get.mockResolvedValue({ ...data, custom: true, start: "2026-11-03", end: "2026-11-09", days: 7 });
    mount("owner", "/institutions/3?period=custom&from=2026-11-03");
    expect(await screen.findByText("Choose both dates to see this range.")).toBeTruthy();
    expect(api.get).not.toHaveBeenCalled();
    expect(screen.queryByText("The dashboard couldn’t be loaded.")).toBeNull();
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-11-09" } });
    await waitFor(() => expect(api.get).toHaveBeenCalledWith(3, expect.objectContaining({ start: "2026-11-03", end: "2026-11-09" })));
    expect(await screen.findByText("Passes waiting")).toBeTruthy();
  });
  it("sends the dates of a month preset", async () => {
    api.get.mockResolvedValue(data);
    mount("owner", "/institutions/3?period=last_month");
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    const query = api.get.mock.calls[0][1];
    expect(query.start).toMatch(/^\d{4}-\d{2}-01$/);
    expect(query.end >= query.start).toBe(true);
    expect(Object.keys(api.get.mock.calls[0][1])).toContain("end");
  });
});
