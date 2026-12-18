/**
 * A deploy replaces the hashed JS chunks. A tab opened before the deploy still asks for the old
 * filenames when the user opens a page it has not loaded yet, the server answers with the HTML
 * fallback, and the browser rejects the module. The server is fine: reloading pulls the new shell.
 * The guard allows one reload per minute (so a genuinely broken build cannot loop) and, unlike a
 * once-per-tab flag, still heals the tab after the next deploy.
 */
const STALE_CHUNK_RE = /failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module|unable to preload css|loading chunk \d+ failed|loading css chunk/i;
const KEY = "sf.stale-chunk-reload-at";
const COOLDOWN_MS = 60_000;

export const isStaleChunkError = (error: unknown): boolean =>
  STALE_CHUNK_RE.test(error instanceof Error ? error.message : String((error as { message?: unknown })?.message ?? error ?? ""));

/** Reloads once per cooldown; returns true when a reload was started. */
export function reloadForNewBuild(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0);
    if (Date.now() - last < COOLDOWN_MS) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch { /* storage blocked: reload anyway, the browser will not loop on its own */ }
  window.location.reload();
  return true;
}

let installed = false;
/** Vite reports a failed preload (stale chunk or CSS) on window; heal it before React sees an error. */
export function installStaleChunkHandler() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("vite:preloadError", (event) => { if (reloadForNewBuild()) event.preventDefault(); });
}
