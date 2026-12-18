import { useSyncExternalStore } from "react";
import { checkHealth } from "./health";

export type OutageReason = "api" | "offline";
export interface OutageState { active: boolean; reason: OutageReason | null; since: number | null }

const IDLE: OutageState = { active: false, reason: null, since: null };
let state: OutageState = IDLE;
const listeners = new Set<() => void>();
let failures: number[] = [];
const THRESHOLD = 3;       // consecutive failures ...
const WINDOW_MS = 20_000;  // ... inside this window

const emit = () => listeners.forEach((l) => l());
const set = (next: OutageState) => { state = next; emit(); };

export const getOutage = () => state;
export function subscribeOutage(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
export const useOutage = () => useSyncExternalStore(subscribeOutage, getOutage, getOutage);

export function reportOutage(reason: OutageReason) {
  if (!state.active) set({ active: true, reason, since: Date.now() });
}
export function clearOutage() { failures = []; if (state.active) set(IDLE); }

let healthEndpoint = "/health";
let confirming = false;
export const setOutageHealthEndpoint = (endpoint: string) => { healthEndpoint = endpoint; };

/**
 * The API layer calls this for network failures and 502/503/504 answers. After a
 * burst of them we ask the health endpoint before taking over the screen, so one
 * flaky feature (a proxy that 504s) never shows the platform-wide outage page.
 */
export function reportApiFailure() {
  const now = Date.now();
  failures = [...failures.filter((t) => now - t < WINDOW_MS), now];
  if (failures.length < THRESHOLD || state.active || confirming) return;
  if (navigator.onLine === false) { reportOutage("offline"); return; }
  confirming = true;
  void checkHealth(healthEndpoint, 5000).then((ok) => {
    confirming = false;
    if (ok) failures = []; else reportOutage("api");
  });
}
/** Any successful API answer proves the platform is up. */
export function reportApiSuccess() { failures = []; }

/** True for the failures that mean "the platform is unreachable", not "this request was refused". */
export function isOutageFailure(status: number | undefined, hasResponse: boolean): boolean {
  if (!hasResponse) return true;
  return status === 502 || status === 503 || status === 504;
}

let installed = false;
export function installOutageListeners() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("offline", () => reportOutage("offline"));
  window.addEventListener("online", () => { if (state.reason === "offline") clearOutage(); });
}
