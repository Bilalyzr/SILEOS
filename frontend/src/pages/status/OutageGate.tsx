import { useEffect, type ReactNode } from "react";
import { SiteDownPage } from "./SiteDownPage";
import { clearOutage, installOutageListeners, setOutageHealthEndpoint, useOutage } from "./outage-store";

/**
 * Wraps the app. When the API layer reports a platform-wide outage (or the
 * browser goes offline) it replaces the UI with the SILEOS 503 page, keeps the
 * app mounted underneath so no state is lost, and restores it once /health passes.
 */
export function OutageGate({ healthEndpoint, children }: { healthEndpoint: string; children: ReactNode }) {
  const outage = useOutage();
  useEffect(() => { installOutageListeners(); setOutageHealthEndpoint(healthEndpoint); }, [healthEndpoint]);
  return (
    <>
      <div style={{ display: outage.active ? "none" : "contents" }}>{children}</div>
      {outage.active ? (
        <div style={{ position: "fixed", inset: 0, zIndex: 2147483000 }}>
          <SiteDownPage
            healthUrl={healthEndpoint}
            mode="outage"
            onRetry={clearOutage}
          />
        </div>
      ) : null}
    </>
  );
}
