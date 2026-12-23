import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkHealth } from "../health";
import { clearMaintenance, reportMaintenance } from "../maintenance-store";
import { OutageGate } from "../OutageGate";

vi.mock("../SiteDownPage", () => ({ SiteDownPage: ({ mode, notice }: { mode: string; notice?: string }) => <p>{mode}: {notice}</p> }));

const body = { maintenance: true, message: "Upgrading tonight", estimatedReturnAt: null };
const gate = () => render(<OutageGate healthEndpoint="/health"><p>app</p></OutageGate>);

afterEach(() => { act(() => clearMaintenance()); window.history.pushState({}, "", "/"); vi.unstubAllGlobals(); });

describe("maintenance mode", () => {
  it("shows the maintenance page with the notice", () => {
    gate();
    let handled = false;
    act(() => { handled = reportMaintenance(503, body); });
    expect(handled).toBe(true);
    expect(screen.getByText("maintenance: Upgrading tonight")).toBeInTheDocument();
  });

  it("leaves ordinary 503s to the outage handling", () => {
    expect(reportMaintenance(503, { detail: "down" })).toBe(false);
  });

  it.each(["/campus/login", "/login"])("never covers %s", (path) => {
    window.history.pushState({}, "", path);
    gate();
    act(() => { reportMaintenance(503, body); });
    expect(screen.queryByText(/maintenance:/)).not.toBeInTheDocument();
  });

  it("does not treat a maintenance health answer as recovered", async () => {
    const answer = (status: string) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ status }))));
    answer("maintenance");
    expect(await checkHealth("/api/health")).toBe(false);
    answer("ok");
    expect(await checkHealth("/api/health")).toBe(true);
  });
});
