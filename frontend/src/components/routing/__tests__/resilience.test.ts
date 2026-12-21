import { afterEach, describe, expect, it, vi } from "vitest";
import { loadWithRetry } from "../lazy-page";
import { checkHealth } from "@/pages/status/health";
import { isOutageFailure } from "@/pages/status";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("loadWithRetry (a chunk blip is not an error page)", () => {
  it("retries a failing chunk and returns it when it comes back", async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error("Failed to fetch dynamically imported module")).mockRejectedValueOnce(new Error("x")).mockResolvedValue({ default: "page" });
    await expect(loadWithRetry(load, [1, 1, 1])).resolves.toEqual({ default: "page" });
    expect(load).toHaveBeenCalledTimes(3);
  });
  it("gives up after the last delay and surfaces the real error", async () => {
    const load = vi.fn().mockRejectedValue(new Error("gone"));
    await expect(loadWithRetry(load, [1, 1])).rejects.toThrow("gone");
    expect(load).toHaveBeenCalledTimes(3);
  });
  it("loads once when nothing fails", async () => {
    const load = vi.fn().mockResolvedValue(1);
    await loadWithRetry(load, [1]);
    expect(load).toHaveBeenCalledTimes(1);
  });
});

describe("health probe", () => {
  const answer = (status: number) => vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: status >= 200 && status < 300, status }));
  it("is healthy on 200 and on a 429 (rate limited means the platform is up)", async () => {
    answer(200); expect(await checkHealth("/health")).toBe(true);
    answer(429); expect(await checkHealth("/health")).toBe(true);
  });
  it("is unhealthy on 503, 502 and when nothing answers", async () => {
    answer(503); expect(await checkHealth("/health")).toBe(false);
    answer(502); expect(await checkHealth("/health")).toBe(false);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("network")));
    expect(await checkHealth("/health")).toBe(false);
  });
  it("a 429 on an API call is never counted toward the outage screen", () => {
    expect(isOutageFailure(429, true)).toBe(false);
    expect(isOutageFailure(503, true)).toBe(true);
    expect(isOutageFailure(undefined, false)).toBe(true);
  });
});
