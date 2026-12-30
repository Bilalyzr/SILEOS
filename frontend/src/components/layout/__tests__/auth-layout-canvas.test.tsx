import { useEffect } from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

const mounts = vi.fn();
vi.mock("@/components/auth/gateway/GatewayCanvas", () => ({
  GatewayCanvas: () => {
    useEffect(() => {
      mounts();
    }, []);
    return <canvas data-testid="gateway-canvas" />;
  },
}));

import { AuthLayout } from "@/components/layout/auth-layout";

// jsdom has neither of these; the layout reads both on mount.
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
window.matchMedia = ((q: string) => ({
  matches: false, media: q, onchange: null, addListener() {}, removeListener() {},
  addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false,
})) as unknown as typeof window.matchMedia;

function Switch() {
  const go = useNavigate();
  return <button onClick={() => go("/signup/lms")}>to-register</button>;
}

describe("auth layout canvas", () => {
  it("keeps one canvas alive when switching between sign in and create account", async () => {
    mounts.mockClear();
    // Same shape as App.tsx: one Route per page, each wrapping its own AuthLayout.
    render(
      <MemoryRouter initialEntries={["/login/lms"]}>
        <Routes>
          <Route path="/login/lms" element={<AuthLayout><Switch /></AuthLayout>} />
          <Route path="/signup/lms" element={<AuthLayout><div>register page</div></AuthLayout>} />
        </Routes>
      </MemoryRouter>,
    );
    const before = screen.getByTestId("gateway-canvas");
    await act(async () => {
      fireEvent.click(screen.getByText("to-register"));
    });
    expect(screen.getByTestId("gateway-canvas")).toBe(before);
    expect(mounts).toHaveBeenCalledTimes(1);
  });
});
