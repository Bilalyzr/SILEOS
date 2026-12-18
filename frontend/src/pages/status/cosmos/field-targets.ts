export interface Pt { x: number; y: number }

const shuffle = <T,>(a: T[]): T[] => {
  for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

/** Points that fall on the glyphs of `text`, fitted to a w x h box. Always returns exactly `count` points. */
export function sampleText(text: string, w: number, h: number, count: number): Pt[] {
  const c = document.createElement("canvas");
  c.width = Math.max(8, Math.ceil(w)); c.height = Math.max(8, Math.ceil(h));
  const ctx = c.getContext("2d");
  if (!ctx) return [];
  let size = c.height * 0.92;
  ctx.font = `800 ${size}px Inter, ui-sans-serif, system-ui, sans-serif`;
  size *= Math.min(1, (c.width * 0.96) / Math.max(1, ctx.measureText(text).width));
  ctx.font = `800 ${size}px Inter, ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(text, c.width / 2, c.height / 2 + size * 0.04);
  const data = ctx.getImageData(0, 0, c.width, c.height).data;
  const hits: Pt[] = [];
  for (let y = 0; y < c.height; y += 2) {
    for (let x = 0; x < c.width; x += 2) if (data[(y * c.width + x) * 4 + 3] > 128) hits.push({ x, y });
  }
  if (!hits.length) return [];
  const picked = shuffle(hits).slice(0, count);
  while (picked.length < count) { const p = hits[(Math.random() * hits.length) | 0]; picked.push({ x: p.x + Math.random() - 0.5, y: p.y + Math.random() - 0.5 }); }
  return picked;
}

/** A lemniscate (the infinity loop, the SashaInfinity emblem) of `count` points centred on cx, cy. */
export function lemniscate(count: number, cx: number, cy: number, a: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < count; i++) {
    const t = (i / count) * Math.PI * 2;
    const d = 1 + Math.sin(t) ** 2;
    out.push({ x: cx + (a * Math.cos(t)) / d + (Math.random() - 0.5) * 3, y: cy + (a * Math.sin(t) * Math.cos(t)) / d + (Math.random() - 0.5) * 3 });
  }
  return out;
}
