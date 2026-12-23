import { useEffect, useRef, useState } from "react";
import { CosmosScene } from "./cosmos/CosmosScene";
import { RECONNECT_SECONDS, useReconnect } from "./useReconnect";

export type SiteDownMode = "outage" | "maintenance" | "unexpected-error";

export interface SiteDownPageProps {
  mode?: SiteDownMode;
  /** Answers 200 when the platform is healthy. */
  healthUrl?: string;
  supportEmail?: string;
  /** Called once the connection is back (default: reload the page). For an unexpected error the button runs this instead of probing. */
  onRetry?: () => void;
  /** Stop the countdown (tests, previews). */
  autoReconnect?: boolean;
  /** Crash screen only: the error text, so a screenshot is enough to diagnose it. */
  errorDetail?: string;
  /** Maintenance only: the Super Admin's message and expected return. */
  notice?: string;
}

const COPY = {
  outage: { eyebrow: "RECONNECTING TO SILEOS", sub: "We're having trouble reaching SILEOS servers right now. Your data is safe — we'll reconnect automatically the moment service resumes." },
  maintenance: { eyebrow: "SCHEDULED MAINTENANCE", sub: "We're rolling out improvements. Your data is safe — we'll reconnect automatically the moment service resumes." },
  "unexpected-error": { eyebrow: "SOMETHING UNEXPECTED HAPPENED", sub: "Something unexpected interrupted your workspace. Your data is safe — reload to pick up where you left off." },
} as const;

/**
 * SILEOS 503 and crash screen on the same cinematic scene as the 404. Each connection check sends a
 * ripple through the starlight; when the platform answers, the scene relights in emerald.
 */
export function SiteDownPage({ mode = "outage", healthUrl = "/health", supportEmail = "support@sashainfinity.com", onRetry, autoReconnect = true, errorDetail, notice }: SiteDownPageProps) {
  const restore = onRetry ?? (() => window.location.reload());
  const crash = mode === "unexpected-error";
  const eng = useReconnect(healthUrl, autoReconnect && !crash, restore);
  const copy = COPY[mode];
  const [signal, setSignal] = useState(0);
  const wasChecking = useRef(false);
  useEffect(() => {
    if (eng.checking && !wasChecking.current) setSignal((n) => n + 1);
    wasChecking.current = eng.checking;
  }, [eng.checking]);

  const primary = crash ? (
    <button type="button" className="cx-btn pri" data-portal onClick={restore}>Reload Workspace</button>
  ) : (
    <button type="button" className="cx-btn pri" data-portal disabled={eng.checking || eng.online} onClick={() => void eng.probe()}>
      {eng.checking ? <><span className="sl-spin" aria-hidden="true" />Checking…</> : "Retry Connection"}
    </button>
  );
  const extra = crash ? (errorDetail ? <p className="cx-target" data-testid="sl-error-detail">{errorDetail}</p> : null) : eng.online ? (
    <p className="cx-target" data-testid="sl-countdown">Connection restored. Reopening your workspace…</p>
  ) : autoReconnect ? (
    <>
      <p className="cx-target" data-testid="sl-countdown">{eng.checking ? "Checking the connection…" : `Auto-checking connection in ${eng.secs}s`}</p>
      <div className="sl-bar" aria-hidden="true"><i key={eng.round} style={{ ["--sl-secs" as string]: `${RECONNECT_SECONDS}s` }} /></div>
    </>
  ) : null;

  return (
    <CosmosScene
      code={crash ? "ERR" : "503"}
      diagCode={crash ? "Workspace error" : "Status 503"}
      eyebrow={eng.online ? "SILEOS IS BACK ONLINE" : copy.eyebrow}
      eyebrowTone={eng.online ? "ok" : crash ? "plain" : "live"}
      variant={eng.online ? "ok" : "down"}
      palette={eng.online ? "emerald" : "copper"}
      signal={signal}
      headline={eng.online ? "SILEOS is back online." : crash ? "This page hit a snag." : "SILEOS is taking a quick breather."}
      sub={eng.online ? "Welcome back. We're restoring where you left off." : copy.sub}
      srText={eng.online ? "Connection restored." : crash ? "This page could not be displayed." : "Status 503. SILEOS is temporarily unavailable."}
      extra={notice ? <><p className="cx-target" data-testid="sl-notice">{notice}</p>{extra}</> : extra}
      actions={<>
        {primary}
        <a className="cx-btn sec" href={`mailto:${supportEmail}?subject=SILEOS%20support`}>Contact SILEOS Support</a>
      </>}
    />
  );
}
