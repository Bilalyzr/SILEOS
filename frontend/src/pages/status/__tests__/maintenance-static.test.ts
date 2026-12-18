// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { JSDOM } from "jsdom";
import { describe, expect, it, vi } from "vitest";

const file = resolve(__dirname, "../../../../public/maintenance.html");
const html = readFileSync(file, "utf8");

const boot = (fetchImpl: (url: string) => Promise<{ ok: boolean; status: number }>) => {
  const dom = new JSDOM(html, {
    runScripts: "dangerously", pretendToBeVisual: true, url: "https://sileos.test/finance/old",
    beforeParse(w) {
      const win = w as unknown as Record<string, unknown>;
      win.fetch = fetchImpl;
      win.ResizeObserver = class { observe() {} disconnect() {} };
      win.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
      (w.HTMLCanvasElement.prototype as unknown as { getContext: () => null }).getContext = () => null;
    },
  });
  return dom;
};

describe("static maintenance.html", () => {
  it("is fully self-contained: no external requests, the logo is inline", () => {
    expect(html).not.toMatch(/(src|href)="https?:/);
    expect(html).not.toMatch(/<link\b/);
    expect(html).toMatch(/src="data:image\/png;base64,/);
    expect(html).toMatch(/alt="SILEOS logo"/);
  });
  it("shows the 503 copy, the retry button, support link and diagnostics for the current path", () => {
    const { window } = boot(() => Promise.reject(new Error("down")));
    const d = window.document;
    expect(d.getElementById("cx-title")?.textContent?.trim()).toBe("SILEOS is taking a quick breather.");
    expect(d.getElementById("cx-eyebrow-text")?.textContent).toBe("RECONNECTING TO SILEOS");
    expect(d.getElementById("cx-retry")?.textContent).toBe("Retry Connection");
    expect(d.querySelector('a[href^="mailto:support@sashainfinity.com"]')).toBeTruthy();
    expect(d.getElementById("cx-path")?.textContent).toBe("/finance/old");
    expect(d.querySelector(".cx-fallback")).toBeTruthy(); // no canvas in jsdom: the static fallback keeps the page usable
    window.close();
  });
  it("keeps waiting while /health fails, and restores once /health and / both answer", async () => {
    const fetchMock = vi.fn((url: string) => Promise.resolve(url === "/health" ? { ok: false, status: 502 } : { ok: true, status: 200 }));
    const { window } = boot(fetchMock);
    const d = window.document;
    (d.getElementById("cx-retry") as HTMLButtonElement).click();
    await new Promise((r) => setTimeout(r, 30));
    expect(d.getElementById("cx-title")?.textContent).not.toMatch(/back online/);
    fetchMock.mockImplementation(() => Promise.resolve({ ok: true, status: 200 }));
    (d.getElementById("cx-retry") as HTMLButtonElement).click();
    await new Promise((r) => setTimeout(r, 30));
    expect(d.getElementById("cx-title")?.textContent?.trim()).toBe("SILEOS is back online.");
    expect(d.getElementById("cx-eyebrow-text")?.textContent).toBe("SILEOS IS BACK ONLINE");
    window.close();
  });
  it("does not restore while the manual gate still answers 503 on /", async () => {
    const { window } = boot((url) => Promise.resolve(url === "/health" ? { ok: true, status: 200 } : { ok: false, status: 503 }));
    (window.document.getElementById("cx-retry") as HTMLButtonElement).click();
    await new Promise((r) => setTimeout(r, 30));
    expect(window.document.getElementById("cx-title")?.textContent).not.toMatch(/back online/);
    window.close();
  });
});
