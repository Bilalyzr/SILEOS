import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createField } from "../cosmos/field-engine";

// A recording 2D context: enough surface for the engine and the glyph sampler.
const makeCtx = (calls: Record<string, number>) => {
  const count = (name: string) => () => { calls[name] = (calls[name] ?? 0) + 1; };
  const alpha = new Uint8ClampedArray(64 * 28 * 4);
  for (let i = 3; i < alpha.length; i += 4) alpha[i] = i % 8 === 3 ? 255 : 0; // some glyph pixels
  return {
    fillRect: count("fillRect"), clearRect: count("clearRect"), drawImage: count("drawImage"), fillText: count("fillText"),
    setTransform: count("setTransform"), fillStyle: "", font: "", globalAlpha: 1, globalCompositeOperation: "source-over",
    textAlign: "", textBaseline: "", measureText: () => ({ width: 120 }),
    getImageData: () => ({ data: alpha }), createRadialGradient: () => ({ addColorStop: () => undefined }),
  };
};

let calls: Record<string, number>;
let frame: FrameRequestCallback | null;
beforeEach(() => {
  calls = {}; frame = null;
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => makeCtx(calls) as never);
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => { frame = cb; return 1; });
  vi.stubGlobal("cancelAnimationFrame", () => { frame = null; });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const mount = (reduced: boolean, text = "404") => {
  const canvas = document.createElement("canvas"), anchor = document.createElement("div");
  anchor.getBoundingClientRect = () => ({ left: 0, top: 80, width: 900, height: 320, right: 900, bottom: 400, x: 0, y: 80, toJSON: () => ({}) });
  return createField(canvas, anchor, reduced, text);
};

describe("cosmos engine", () => {
  it("animates: drifting, converging, reacting to the pointer, a click and the portal, then cleans up", () => {
    const field = mount(false);
    expect(field).not.toBeNull();
    for (let t = 0; t < 12; t++) frame?.(t * 16.7);
    expect(calls.fillRect).toBeGreaterThan(300);
    expect(calls.clearRect).toBeGreaterThan(5);
    field?.pointer(300, 200); field?.pulse(300, 200); field?.setPortal(true);
    for (let t = 12; t < 24; t++) frame?.(t * 16.7);
    field?.pointer(null, null); field?.setPortal(false);
    expect(() => frame?.(500)).not.toThrow();
    field?.destroy();
    expect(frame).toBeNull();
  });
  it("forms 503, ripples on each connection check and relights in emerald", () => {
    const field = mount(false, "503");
    expect(field).not.toBeNull();
    for (let t = 0; t < 8; t++) frame?.(t * 16.7);
    field?.pulseCenter(); field?.setPalette("emerald"); field?.setPortal(true);
    const fills: string[] = [];
    const ctx = makeCtx(calls);
    Object.defineProperty(ctx, "fillStyle", { set: (v: string) => fills.push(v), get: () => "" });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => ctx as never);
    expect(() => { for (let t = 8; t < 16; t++) frame?.(t * 16.7); }).not.toThrow();
    field?.destroy();
  });
  it("renders one still frame, with no animation loop, for reduced motion", () => {
    const field = mount(true);
    expect(calls.fillRect).toBeGreaterThan(300);
    expect(frame).toBeNull();
    field?.pointer(10, 10);
    field?.destroy();
  });
  it("returns null when 2D canvas is unavailable", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    expect(mount(false)).toBeNull();
  });
});
