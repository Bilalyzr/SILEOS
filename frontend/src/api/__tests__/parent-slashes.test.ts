// The backend runs with redirect_slashes=False, so one appended slash turns a parent call into a 404.
// Screen tests mock parentService, so only this one sees the address that really leaves the browser.
import { describe, expect, it } from "vitest";
import { api } from "@/api/axios";
import { parentService } from "@/api/parent";

describe("parent portal addresses", () => {
  it("never gain a trailing slash", async () => {
    const sent: string[] = [];
    const real = api.defaults.adapter;
    api.defaults.adapter = async (config) => {
      sent.push(config.url ?? "");
      return { data: {}, status: 200, statusText: "OK", headers: {}, config };
    };
    try {
      const calls = Object.values(parentService) as ((...args: unknown[]) => Promise<unknown>)[];
      // Every method, with ids where it takes them; the arguments after those do not reach the path.
      for (const call of calls) await call(7, 3, new Blob(["x"]));
      expect(sent).toHaveLength(calls.length);
      expect(sent.filter((url) => !url.startsWith("/parent/") || url.split("?")[0].endsWith("/"))).toEqual([]);
    } finally {
      api.defaults.adapter = real;
    }
  });
});
