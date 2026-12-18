import { pickQuality, type Quality } from "./field-quality";
import { lemniscate, sampleText, type Pt } from "./field-targets";

export type Palette = "copper" | "emerald";

export interface Field {
  /** Morph the numerals into the infinity emblem (the way back) and back. */
  setPortal(on: boolean): void;
  /** Copper while something is wrong, emerald once it is restored. */
  setPalette(p: Palette): void;
  /** A ripple from the middle of the numerals (e.g. each connection check). */
  pulseCenter(): void;
  pointer(x: number | null, y: number | null): void;
  pulse(x: number, y: number): void;
  destroy(): void;
}

const TONES: Record<Palette, string[]> = {
  copper: ["rgba(245,239,230,0.92)", "rgba(253,186,116,0.9)", "rgba(234,88,12,0.95)"],
  emerald: ["rgba(236,253,245,0.92)", "rgba(110,231,183,0.9)", "rgba(16,185,129,0.95)"],
};
const GLOW: Record<Palette, [string, string]> = { copper: ["rgba(234,88,12,0.34)", "rgba(180,70,20,0.12)"], emerald: ["rgba(16,185,129,0.3)", "rgba(6,120,90,0.12)"] };
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function glowSprite(p: Palette): HTMLCanvasElement {
  const g = document.createElement("canvas"); g.width = g.height = 256;
  const c = g.getContext("2d");
  if (c) {
    const grad = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, GLOW[p][0]); grad.addColorStop(0.45, GLOW[p][1]); grad.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = grad; c.fillRect(0, 0, 256, 256);
  }
  return g;
}

/**
 * The Unmapped Chapter: particles drift as starlight, then converge into "404" inside the
 * anchor element. The pointer parts them, a click sends a ripple through them, and focusing the
 * return button re-forms them into the infinity loop. Canvas 2D, no dependencies.
 */
export function createField(canvas: HTMLCanvasElement, anchor: HTMLElement, reduced: boolean, text = "404"): Field | null {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  let w = 0, h = 0, dpr = 1, raf = 0, last = 0, start = 0, started = false;
  const q: Quality = pickQuality(window.innerWidth);
  let active = q.count;
  const N = q.count;
  const x = new Float32Array(N), y = new Float32Array(N), vx = new Float32Array(N), vy = new Float32Array(N);
  const tx = new Float32Array(N), ty = new Float32Array(N), delay = new Float32Array(N), size = new Float32Array(N);
  const S = q.stars, sx = new Float32Array(S), sy = new Float32Array(S), ss = new Float32Array(S), sp = new Float32Array(S);
  for (let i = 0; i < S; i++) { sx[i] = Math.random(); sy[i] = Math.random(); ss[i] = 0.4 + Math.random() * 1.1; sp[i] = Math.random() * 6.28; }
  const sprites = { copper: glowSprite("copper"), emerald: glowSprite("emerald") };
  let palette: Palette = "copper";
  let word: Pt[] = [], loop: Pt[] = [], portal = false;
  let cx = 0, cy = 0, rw = 0, rh = 0;
  let px = -1e4, py = -1e4, presence = 0, wantPresence = 0, parx = 0, targetParx = 0;
  const ripples: { x: number; y: number; t: number }[] = [];
  let slow = 0, frames = 0, acc = 0, shrinks = 0;

  const retarget = () => {
    const cur = portal ? loop : word;
    for (let i = 0; i < N; i++) { const p = cur[i % Math.max(1, cur.length)]; if (p) { tx[i] = p.x; ty[i] = p.y; } }
  };

  const layout = () => {
    w = window.innerWidth; h = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, q.dprCap);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const r = anchor.getBoundingClientRect();
    rw = Math.min(r.width * 0.96, r.height / 0.46, 820); rh = rw * 0.42;
    cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    const ox = cx - rw / 2, oy = cy - rh / 2;
    word = sampleText(text, rw, rh, N).map((p) => ({ x: p.x + ox, y: p.y + oy }));
    loop = lemniscate(N, cx, cy, rw * 0.46);
    retarget();
    if (!started) {
      for (let i = 0; i < N; i++) {
        x[i] = Math.random() * w; y[i] = Math.random() * h;
        vx[i] = (Math.random() - 0.5) * 0.5; vy[i] = (Math.random() - 0.5) * 0.5;
        delay[i] = 0.7 + Math.random() * 1.9; size[i] = 1.1 + Math.random() * 1.3;
      }
      started = true;
    }
    if (reduced) { for (let i = 0; i < N; i++) { x[i] = tx[i]; y[i] = ty[i]; } draw(0); }
  };

  const draw = (t: number) => {
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = "source-over";
    for (let i = 0; i < S; i++) {
      ctx.fillStyle = `rgba(190,200,225,${0.18 + 0.3 * (0.5 + 0.5 * Math.sin(t * 0.4 + sp[i]))})`;
      ctx.fillRect(sx[i] * w + parx * ss[i], sy[i] * h, ss[i], ss[i]);
    }
    const conv = reduced ? 1 : clamp((t - 1.4) / 2.2, 0, 1);
    ctx.globalAlpha = conv * (portal ? 1 : 0.85);
    ctx.drawImage(sprites[palette], cx - rw * 0.85, cy - rh * 1.3, rw * 1.7, rh * 2.6);
    ctx.globalAlpha = presence * 0.5;
    if (presence > 0.01) ctx.drawImage(sprites[palette], px - 130, py - 130, 260, 260);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "lighter";
    const a = Math.floor(active * 0.72), b = Math.floor(active * 0.92);
    for (let tone = 0; tone < 3; tone++) {
      ctx.fillStyle = TONES[palette][tone];
      const from = tone === 0 ? 0 : tone === 1 ? a : b, to = tone === 0 ? a : tone === 1 ? b : active;
      for (let i = from; i < to; i++) ctx.fillRect(x[i], y[i], size[i], size[i]);
    }
    ctx.globalCompositeOperation = "source-over";
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (!last) { last = now; start = now; }
    const dtMs = now - last, dt = Math.min(0.05, dtMs / 1000), f = dt * 60, t = (now - start) / 1000;
    last = now;
    frames++; acc += dtMs;
    if (frames === 45) { slow = acc / frames; frames = 0; acc = 0; if (slow > 24 && shrinks < 2 && active > 260) { active = Math.floor(active * 0.7); shrinks++; } }
    presence += (wantPresence - presence) * 0.08 * f;
    parx += (targetParx - parx) * 0.05 * f;
    const damp = Math.pow(0.86, f), R = w < 640 ? 70 : 96, R2 = R * R;
    for (let k = ripples.length - 1; k >= 0; k--) if (t - ripples[k].t > 1.4) ripples.splice(k, 1);
    for (let i = 0; i < active; i++) {
      if (t < delay[i]) {
        x[i] += vx[i] * f; y[i] += vy[i] * f;
        if (x[i] < 0) x[i] = w; else if (x[i] > w) x[i] = 0;
        if (y[i] < 0) y[i] = h; else if (y[i] > h) y[i] = 0;
        continue;
      }
      const wob = Math.sin(t * 0.6 + i * 0.37) * 1.1;
      vx[i] += (tx[i] + wob + parx * 0.25 - x[i]) * 0.05 * f;
      vy[i] += (ty[i] + Math.cos(t * 0.5 + i * 0.21) * 1.1 - y[i]) * 0.05 * f;
      const dx = x[i] - px, dy = y[i] - py, d2 = dx * dx + dy * dy;
      if (d2 < R2 && d2 > 0.01) { const d = Math.sqrt(d2), s = (1 - d / R) ** 2 * 5.5; vx[i] += (dx / d) * s * f; vy[i] += (dy / d) * s * f; }
      for (let k = 0; k < ripples.length; k++) {
        const rp = ripples[k], rx = x[i] - rp.x, ry = y[i] - rp.y, d = Math.sqrt(rx * rx + ry * ry) || 1;
        const band = Math.abs(d - (t - rp.t) * 420);
        if (band < 28) { const s = (1 - band / 28) * (1 - (t - rp.t) / 1.4) * 4.5; vx[i] += (rx / d) * s * f; vy[i] += (ry / d) * s * f; }
      }
      vx[i] *= damp; vy[i] *= damp;
      x[i] += vx[i] * f; y[i] += vy[i] * f;
    }
    draw(t);
  };

  const run = () => { if (reduced || raf) return; last = 0; raf = requestAnimationFrame(frame); };
  const halt = () => { cancelAnimationFrame(raf); raf = 0; };
  const onVisible = () => (document.hidden ? halt() : run());
  const ro = new ResizeObserver(() => layout());
  ro.observe(anchor);
  window.addEventListener("resize", layout);
  document.addEventListener("visibilitychange", onVisible);
  layout();
  run();

  return {
    setPortal(on) {
      if (portal === on) return;
      portal = on; retarget();
      if (reduced) { for (let i = 0; i < N; i++) { x[i] = tx[i]; y[i] = ty[i]; } draw(0); return; }
      for (let i = 0; i < N; i++) { vx[i] += (Math.random() - 0.5) * 2.4; vy[i] += (Math.random() - 0.5) * 2.4; }
    },
    pointer(nx, ny) {
      if (reduced) return;
      if (nx === null || ny === null) { wantPresence = 0; px = py = -1e4; targetParx = 0; return; }
      px = nx; py = ny; wantPresence = 1; targetParx = (nx / w - 0.5) * -16;
    },
    setPalette(next) { palette = next; if (reduced) draw(0); },
    pulseCenter() { if (!reduced && ripples.length < 4) ripples.push({ x: cx, y: cy, t: (performance.now() - start) / 1000 }); },
    pulse(nx, ny) { if (!reduced && ripples.length < 4) ripples.push({ x: nx, y: ny, t: (performance.now() - start) / 1000 }); },
    destroy() { halt(); ro.disconnect(); window.removeEventListener("resize", layout); document.removeEventListener("visibilitychange", onVisible); },
  };
}
