/** One health probe: true only for an OK response within the timeout. Never throws. */
export async function checkHealth(endpoint: string, timeoutMs = 6000): Promise<boolean> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(endpoint, { cache: "no-store", signal: ctl.signal, headers: { Accept: "application/json" } });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
