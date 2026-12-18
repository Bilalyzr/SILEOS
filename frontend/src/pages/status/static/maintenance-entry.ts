/**
 * Behaviour of the static maintenance page (public/maintenance.html), built into one inline script by
 * scripts/build-maintenance.mjs. It reuses the React page's particle engine and chart data, so the
 * outage page looks and moves exactly like <SiteDownPage />, with no network dependency.
 */
import { LINKS, NODES } from "../cosmos/chart-data";
import { createField } from "../cosmos/field-engine";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const words = (text: string) => text.split(" ").map((w, i) => `<span class="cx-word" style="animation-delay:${2.5 + i * 0.1}s">${w}</span> `).join("");
const title = $("cx-title");
title.innerHTML = words(title.textContent ?? "");

// Star chart, drawn from the shared geometry.
const lines = LINKS.map(([a, b], i) => `<line class="cx-link" pathLength="1" style="animation-delay:${0.5 + i * 0.14}s" x1="${NODES[a][0]}" y1="${NODES[a][1]}" x2="${NODES[b][0]}" y2="${NODES[b][1]}"/>`).join("");
const dots = NODES.map(([x, y], i) => `<circle class="cx-node" style="animation-delay:${0.4 + i * 0.12}s" cx="${x}" cy="${y}" r="2.4"/>`).join("");
$("cx-chart-host").innerHTML = `<svg class="cx-chart is-down" viewBox="0 0 1000 560" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="0.8">${lines}<circle class="cx-void" cx="500" cy="280" r="46" stroke-dasharray="3 7"/></g><g fill="currentColor">${dots}</g></svg>`;

// Scene.
const canvas = $<HTMLCanvasElement>("cx-canvas"), anchor = $("cx-anchor"), actions = $("cx-actions");
const field = createField(canvas, anchor, reduced, "503");
if (!field) canvas.outerHTML = '<div class="cx-fallback" aria-hidden="true"><span>503</span></div>';
window.addEventListener("pointermove", (e) => field?.pointer(e.clientX, e.clientY), { passive: true });
window.addEventListener("pointerdown", (e) => { if (!(e.target as Element).closest("a,button")) { field?.pointer(e.clientX, e.clientY); field?.pulse(e.clientX, e.clientY); } }, { passive: true });
window.addEventListener("pointerup", () => field?.pointer(null, null), { passive: true });
const reach = (e: Event) => field?.setPortal(!!(e.target as Element).closest("[data-portal]"));
actions.addEventListener("mouseover", reach); actions.addEventListener("focusin", reach);
actions.addEventListener("mouseleave", () => field?.setPortal(false)); actions.addEventListener("focusout", () => field?.setPortal(false));

// Coordinates, diagnostics and the support reference.
const coord = $("cx-coord");
window.addEventListener("pointermove", (e) => {
  const lon = (e.clientX / innerWidth) * 360 - 180, lat = 90 - (e.clientY / innerHeight) * 180;
  coord.textContent = `${lat >= 0 ? "N" : "S"} ${Math.abs(lat).toFixed(1).padStart(4, "0")}° · ${lon >= 0 ? "E" : "W"} ${Math.abs(lon).toFixed(1).padStart(5, "0")}°`;
}, { passive: true });
const now = new Date(), path = location.pathname || "/";
$("cx-path").textContent = path;
$("cx-time").textContent = now.toISOString().replace("T", " ").slice(0, 19) + " UTC";
const ref = `SILEOS-503-${now.toISOString().replace(/\D/g, "").slice(0, 14)}-${path}`;
const copyBtn = $("cx-copy");
copyBtn.addEventListener("click", () => {
  const done = () => { copyBtn.textContent = "Copied"; setTimeout(() => { copyBtn.textContent = "Copy reference"; }, 2000); };
  if (navigator.clipboard?.writeText) { navigator.clipboard.writeText(ref).then(done, done); return; }
  const t = document.createElement("textarea"); t.value = ref; document.body.appendChild(t); t.select();
  try { document.execCommand("copy"); } catch { /* nothing to do */ }
  document.body.removeChild(t); done();
});

// Auto-reconnect: every 15 seconds ask /health, then make sure "/" no longer answers 5xx
// (/health is exempt from the manual maintenance gate, so this prevents a reload loop).
const meta = $("cx-meta"), bar = $("cx-barfill"), retry = $<HTMLButtonElement>("cx-retry");
let seconds = 15, busy = false, back = false;
const arm = () => { seconds = 15; bar.style.animation = "none"; void bar.offsetWidth; bar.style.animation = ""; };
const recovered = () => {
  back = true;
  document.querySelector(".sileos-cosmos")?.classList.add("is-ok");
  field?.setPalette("emerald"); field?.setPortal(true);
  title.innerHTML = words("SILEOS is back online."); $("cx-sub").textContent = "Welcome back. We're restoring where you left off.";
  const eyebrow = $("cx-eyebrow"); eyebrow.className = "cx-eyebrow ok"; $("cx-eyebrow-text").textContent = "SILEOS IS BACK ONLINE";
  meta.textContent = "Connection restored. Reopening your workspace…"; retry.disabled = true;
  setTimeout(() => location.reload(), 1100);
};
const check = () => {
  if (busy || back) return;
  if (typeof fetch !== "function") { location.reload(); return; }
  busy = true; retry.disabled = true; retry.textContent = "Checking…"; meta.textContent = "Checking the connection…"; field?.pulseCenter();
  fetch("/health", { cache: "no-store" })
    .then((r) => { if (!r.ok) throw new Error("down"); return fetch("/", { cache: "no-store" }).then((p) => { if (p.status >= 500) throw new Error("gated"); }); })
    .then(recovered)
    .catch(() => { arm(); })
    .then(() => { busy = false; if (!back) { retry.disabled = false; retry.textContent = "Retry Connection"; } });
};
retry.addEventListener("click", check);
setInterval(() => {
  if (busy || back) return;
  seconds -= 1;
  meta.textContent = seconds > 0 ? `Auto-checking connection in ${seconds}s` : "Checking the connection…";
  if (seconds <= 0) check();
}, 1000);
