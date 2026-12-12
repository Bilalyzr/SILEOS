import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { useUrlFilters } from "../use-url-filters";

const DEFAULTS = { period: "30", q: "" };

function setup(url = "/institutions/3/finance") {
  const wrapper = ({ children }: { children: ReactNode }) => <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>;
  return renderHook(() => ({ filters: useUrlFilters(DEFAULTS), location: useLocation() }), { wrapper });
}

describe("useUrlFilters", () => {
  it("reads values from the URL and falls back to the defaults", () => {
    const { result } = setup("/x?q=asha");
    expect(result.current.filters.values).toEqual({ period: "30", q: "asha" });
    expect(result.current.filters.active).toEqual(["q"]);
  });
  it("writes a changed value and leaves a default out of the URL", () => {
    const { result } = setup();
    act(() => result.current.filters.set({ period: "90" }));
    expect(result.current.location.search).toBe("?period=90");
    act(() => result.current.filters.set({ period: "30" }));
    expect(result.current.location.search).toBe("");
  });
  it("clears every filter at once and keeps other parameters", () => {
    const { result } = setup("/x?q=asha&period=7&tab=1");
    act(() => result.current.filters.clear());
    expect(result.current.location.search).toBe("?tab=1");
    expect(result.current.filters.active).toEqual([]);
  });
});
