import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NotFoundPage, OutageGate, SiteDownPage, clearOutage, reportApiFailure, reportApiSuccess } from "..";
import { pickQuality } from "../cosmos/field-quality";
import { lemniscate } from "../cosmos/field-targets";
import { AppErrorBoundary } from "@/components/common/AppErrorBoundary";

const fetchMock = vi.fn();
beforeEach(() => { vi.stubGlobal("fetch", fetchMock); fetchMock.mockReset(); clearOutage(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("SILEOS 404 (The Unmapped Chapter)", () => {
  beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null); });
  it("states the error plainly: pill, headline, the missing path and a dashboard link", () => {
    render(<NotFoundPage homeRoute="/finance/dashboard" isAuthenticated />);
    expect(screen.getByText("ERROR 404 • PAGE NOT FOUND")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("The coordinates don't lead anywhere. ");
    expect(screen.getByRole("alert").textContent).toMatch(/Error 404\. Page not found/);
    expect(screen.getByText(/hasn't been written yet/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Return to My Dashboard" }).getAttribute("href")).toBe("/finance/dashboard");
    expect(screen.getByTestId("sl-diag").textContent).toMatch(/Error 404/);
    const logo = screen.getByAltText("SILEOS logo");
    expect(logo.getAttribute("src")).toBe("/brand/sileos-lion.png");
    expect(screen.getByText("SILEOS")).toBeTruthy();
  });
  it("falls back to a static 404 when canvas is unavailable, with navigation intact", () => {
    const { container } = render(<NotFoundPage homeRoute="/h" isAuthenticated />);
    expect(container.querySelector(".cx-fallback")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Return to My Dashboard" })).toBeTruthy();
  });
  it("marks the page noindex while mounted and restores the title", () => {
    const before = document.title;
    const { unmount } = render(<NotFoundPage homeRoute="/h" isAuthenticated />);
    expect(document.title).toMatch(/^404/);
    expect(document.head.querySelector('meta[name="robots"][content="noindex"]')).toBeTruthy();
    unmount();
    expect(document.title).toBe(before);
    expect(document.head.querySelector('meta[name="robots"][content="noindex"]')).toBeNull();
  });
  it("sends a signed-out visitor to /login and uses the host router", () => {
    const go = vi.fn();
    render(<NotFoundPage homeRoute="/home" isAuthenticated={false} onNavigate={go} />);
    const link = screen.getByRole("link", { name: "Sign in to SILEOS" });
    expect(link.getAttribute("href")).toBe("/login");
    fireEvent.click(link);
    expect(go).toHaveBeenCalledWith("/login");
  });
  it("Go Back falls back to home when there is no history", () => {
    const go = vi.fn();
    vi.spyOn(window.history, "length", "get").mockReturnValue(1);
    render(<NotFoundPage homeRoute="/home" isAuthenticated onNavigate={go} />);
    fireEvent.click(screen.getByRole("button", { name: "Go Back" }));
    expect(go).toHaveBeenCalledWith("/home");
  });
  it("copies a support reference", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    render(<NotFoundPage homeRoute="/h" isAuthenticated />);
    fireEvent.click(screen.getByRole("button", { name: "Copy error reference" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/^SILEOS-404-\d{14}-/)));
    expect(await screen.findByText("Copied")).toBeTruthy();
  });
});

describe("cosmos helpers", () => {
  it("shrinks the particle budget for phones and weak devices", () => {
    vi.stubGlobal("navigator", { hardwareConcurrency: 16 });
    expect(pickQuality(1440).count).toBe(1500);
    expect(pickQuality(800).count).toBe(820);
    expect(pickQuality(390).count).toBe(420);
    vi.stubGlobal("navigator", { hardwareConcurrency: 2 });
    expect(pickQuality(1440).count).toBe(900);
  });
  it("builds the infinity loop around its centre", () => {
    const pts = lemniscate(200, 100, 50, 80);
    expect(pts).toHaveLength(200);
    const xs = pts.map((p) => p.x);
    expect(Math.max(...xs)).toBeGreaterThan(160);
    expect(Math.min(...xs)).toBeLessThan(40);
    expect(Math.abs(pts.reduce((t, p) => t + p.y, 0) / pts.length - 50)).toBeLessThan(5);
  });
});

describe("SILEOS 503", () => {
  beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null); });
  beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null); });
  it("renders the spec copy and recovers on 200 OK", async () => {
    fetchMock.mockResolvedValue({ ok: true });
    const back = vi.fn();
    render(<SiteDownPage healthUrl="/health" onRetry={back} />);
    expect(screen.getByText("RECONNECTING TO SILEOS")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("SILEOS is taking a quick breather. ");
    expect(screen.getByAltText("SILEOS logo")).toBeTruthy();
    expect(screen.getByTestId("sl-countdown").textContent).toBe("Auto-checking connection in 15s");
    fireEvent.click(screen.getByRole("button", { name: "Retry Connection" }));
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("SILEOS is back online. "));
    expect(fetchMock).toHaveBeenCalledWith("/health", expect.objectContaining({ cache: "no-store" }));
    await waitFor(() => expect(back).toHaveBeenCalled(), { timeout: 3000 });
  });
  it("stays up and counts down again while the server is still down", async () => {
    fetchMock.mockRejectedValue(new Error("down"));
    render(<SiteDownPage healthUrl="/health" />);
    fireEvent.click(screen.getByRole("button", { name: "Retry Connection" }));
    await waitFor(() => expect(screen.getByTestId("sl-countdown").textContent).toBe("Auto-checking connection in 15s"));
    expect(screen.getByRole("heading", { level: 1 }).textContent).not.toMatch(/back online/);
  });
  it("shows the maintenance pill and a support link", () => {
    render(<SiteDownPage mode="maintenance" supportEmail="help@example.test" autoReconnect={false} />);
    expect(screen.getByText("SCHEDULED MAINTENANCE")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Contact SILEOS Support" }).getAttribute("href")).toMatch(/^mailto:help@example\.test/);
  });
});

describe("app error boundary", () => {
  beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null); });
  beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null); });
  it("shows Reload Workspace instead of a blank screen when a page crashes", () => {
    const Boom = () => { throw new Error("kaboom"); };
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<AppErrorBoundary><Boom /></AppErrorBoundary>);
    expect(screen.getByRole("button", { name: "Reload Workspace" })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toMatch(/could not be displayed/);
    expect(screen.getByRole("heading", { level: 1 }).textContent).not.toMatch(/breather/);
  });
  it("reconnects on its own for a network crash", () => {
    const Boom = () => { throw new Error("Network Error"); };
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<AppErrorBoundary><Boom /></AppErrorBoundary>);
    expect(screen.getByRole("button", { name: "Retry Connection" })).toBeTruthy();
  });
});

describe("outage gate", () => {
  beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null); });
  beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null); });
  it("takes over after failures that /health confirms and hands the app back", async () => {
    fetchMock.mockResolvedValue({ ok: false });
    render(<OutageGate healthEndpoint="/health"><p>app content</p></OutageGate>);
    await act(async () => { reportApiFailure(); reportApiFailure(); reportApiFailure(); });
    await waitFor(() => expect(screen.getByText("RECONNECTING TO SILEOS")).toBeTruthy());
    fetchMock.mockResolvedValue({ ok: true });
    fireEvent.click(screen.getByRole("button", { name: "Retry Connection" }));
    await waitFor(() => expect(screen.queryByText("RECONNECTING TO SILEOS")).toBeNull(), { timeout: 4000 });
    expect(screen.getByText("app content")).toBeTruthy();
  });
  it("ignores a burst of failures when /health says the platform is fine", async () => {
    fetchMock.mockResolvedValue({ ok: true });
    render(<OutageGate healthEndpoint="/health"><p>app content</p></OutageGate>);
    await act(async () => { reportApiFailure(); reportApiFailure(); reportApiFailure(); });
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByText("RECONNECTING TO SILEOS")).toBeNull();
    reportApiSuccess();
  });
});
