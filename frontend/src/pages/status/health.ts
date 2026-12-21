/**
 * One health probe: true when the platform answers within the timeout. A 429 means the edge refused
 * this one request because of its rate limit, which proves the platform is up, so it is not an outage.
 * Never throws.
 */
export async function checkHealth(endpoint: string, timeoutMs = 6000): Promise<boolean> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(endpoint, { cache: "no-store", signal: ctl.signal, headers: { Accept: "application/json" } });
    return res.ok || res.status === 429;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
