import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isStaleChunkError, reloadForNewBuild } from "../stale-chunk";

const reload = vi.fn();
beforeEach(() => {
  sessionStorage.clear(); reload.mockReset();
  Object.defineProperty(window, "location", { configurable: true, value: { ...window.location, reload } });
});
afterEach(() => { vi.useRealTimers(); });

describe("stale chunk guard", () => {
  it("recognises the browsers' dynamic-import failures but not ordinary errors", () => {
    for (const m of ["Failed to fetch dynamically imported module: https://x/assets/a-1.js", "error loading dynamically imported module", "Importing a module script failed.", "Loading chunk 12 failed."])
      expect(isStaleChunkError(new Error(m))).toBe(true);
    expect(isStaleChunkError(new Error("Cannot read properties of undefined"))).toBe(false);
    expect(isStaleChunkError(undefined)).toBe(false);
  });
  it("reloads once per minute, and again after the next deploy", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-18T10:00:00Z"));
    expect(reloadForNewBuild()).toBe(true);
    expect(reloadForNewBuild()).toBe(false);          // a broken build cannot loop
    expect(reload).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date("2026-12-18T10:30:00Z")); // a later deploy still heals the same tab
    expect(reloadForNewBuild()).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });
});
