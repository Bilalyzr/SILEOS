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
    if (res.status === 429) return true;
    if (!res.ok) return false;
    // /api/health answers 200 during maintenance and says so in the body.
    const body = await Promise.resolve().then(() => res.json()).catch(() => null) as { status?: string } | null; // no body is fine
    return body?.status !== "maintenance";
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
