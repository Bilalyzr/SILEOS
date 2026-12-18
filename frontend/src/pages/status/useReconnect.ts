import { useCallback, useEffect, useRef, useState } from "react";
import { checkHealth } from "./health";

export const RECONNECT_SECONDS = 15;

/**
 * Auto-reconnect engine: counts down 15s, pings the health URL, and reports the
 * moment it answers 200 OK. Manual retry shares the same probe.
 */
export function useReconnect(healthUrl: string, enabled: boolean, onOnline: () => void) {
  const [secs, setSecs] = useState(RECONNECT_SECONDS);
  const [round, setRound] = useState(0);
  const [checking, setChecking] = useState(false);
  const [online, setOnline] = useState(false);
  const done = useRef(false);

  const probe = useCallback(async () => {
    if (done.current) return;
    setChecking(true);
    const ok = await checkHealth(healthUrl);
    setChecking(false);
    if (ok) { done.current = true; setOnline(true); setTimeout(onOnline, 900); return; }
    setSecs(RECONNECT_SECONDS);
    setRound((r) => r + 1);
  }, [healthUrl, onOnline]);

  useEffect(() => {
    if (!enabled || online || checking) return;
    if (secs <= 0) { void probe(); return; }
    const t = setTimeout(() => setSecs((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [enabled, online, checking, secs, probe]);

  return { secs, round, checking, online, probe };
}
