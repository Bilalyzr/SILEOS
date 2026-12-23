import { useEffect, type ReactNode } from "react";
import { SiteDownPage } from "./SiteDownPage";
import { clearMaintenance, useMaintenance } from "./maintenance-store";
import { clearOutage, installOutageListeners, setOutageHealthEndpoint, useOutage } from "./outage-store";

const noticeText = ({ message, estimatedReturnAt }: { message: string; estimatedReturnAt: string | null }) =>
  [message, estimatedReturnAt ? `Expected back ${new Date(estimatedReturnAt).toLocaleString()}.` : ""].filter(Boolean).join(" ");

/**
 * Wraps the app. When the API layer reports a platform-wide outage (or the
 * browser goes offline) it replaces the UI with the SILEOS 503 page, keeps the
 * app mounted underneath so no state is lost, and restores it once /health passes.
 */
export function OutageGate({ healthEndpoint, children }: { healthEndpoint: string; children: ReactNode }) {
  const outage = useOutage();
  const maintenance = useMaintenance();
  useEffect(() => { installOutageListeners(); setOutageHealthEndpoint(healthEndpoint); }, [healthEndpoint]);
  return (
    <>
      <div style={{ display: outage.active || maintenance ? "none" : "contents" }}>{children}</div>
      {outage.active || maintenance ? (
        <div style={{ position: "fixed", inset: 0, zIndex: 2147483000 }}>
          {outage.active ? (
            <SiteDownPage healthUrl={healthEndpoint} mode="outage" onRetry={clearOutage} />
          ) : (
            <SiteDownPage healthUrl="/api/health" mode="maintenance" onRetry={clearMaintenance} notice={noticeText(maintenance!)} />
          )}
        </div>
      ) : null}
    </>
  );
}
