/** Set when the server answers 503 {maintenance: true}. The Super Admin never receives that answer. */
import { useSyncExternalStore } from "react";

export interface MaintenanceNotice { message: string; estimatedReturnAt: string | null }

let notice: MaintenanceNotice | null = null;
const listeners = new Set<() => void>();
const set = (next: MaintenanceNotice | null) => { notice = next; listeners.forEach((l) => l()); };

/** Sign-in stays reachable, or a signed-out Super Admin could never get back in. */
export const isSignInPath = (path: string) => /^\/(campus\/)?(login|auth)(\/|$)/.test(path);

/** True when the answer was the maintenance one (so it is not counted as an outage). */
export function reportMaintenance(status: number | undefined, data: unknown): boolean {
  const body = data as { maintenance?: boolean; message?: string; estimatedReturnAt?: string | null } | undefined;
  if (status !== 503 || body?.maintenance !== true) return false;
  if (!notice && !isSignInPath(window.location.pathname)) set({ message: body.message ?? "", estimatedReturnAt: body.estimatedReturnAt ?? null });
  return true;
}
export const clearMaintenance = () => set(null);
export const useMaintenance = () => useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, () => notice, () => notice);
