import { useEffect } from "react";
import { CosmosScene } from "./cosmos/CosmosScene";

export interface NotFoundPageProps {
  /** The signed-in user's home (dashboard) route. */
  homeRoute: string;
  isAuthenticated: boolean;
  supportEmail?: string;
  /** Host-router navigation; plain links and history are used when omitted. */
  onNavigate?: (href: string) => void;
}

/**
 * SILEOS 404, "The Unmapped Chapter": the missing page is a gap in a star chart. The primary action
 * is on screen from the first moments and is never gated by the scene.
 */
export function NotFoundPage({ homeRoute, isAuthenticated, supportEmail = "support@sashainfinity.com", onNavigate }: NotFoundPageProps) {
  const path = typeof window !== "undefined" ? window.location.pathname : "/";
  const target = isAuthenticated ? homeRoute : "/login";

  useEffect(() => {
    const prevTitle = document.title;
    document.title = "404 · Page not found · SILEOS";
    const meta = document.createElement("meta");
    meta.name = "robots"; meta.content = "noindex";
    document.head.appendChild(meta);
    return () => { document.title = prevTitle; meta.remove(); };
  }, []);

  const goHome = (e: React.MouseEvent) => {
    if (onNavigate && !e.metaKey && !e.ctrlKey) { e.preventDefault(); onNavigate(target); }
  };
  const goBack = () => {
    if (window.history.length > 1) window.history.back();
    else if (onNavigate) onNavigate(homeRoute);
    else window.location.assign(homeRoute);
  };

  return (
    <CosmosScene
      code="404"
      diagCode="Error 404"
      eyebrow="ERROR 404 • PAGE NOT FOUND"
      headline="The coordinates don't lead anywhere."
      sub="This corner of SILEOS hasn't been written yet. The link may be mistyped, or the page has moved."
      srText="Error 404. Page not found."
      path={path}
      extra={<p className="cx-target">Target <code title={path}>{path}</code> — no star at these coordinates</p>}
      actions={<>
        <a className="cx-btn pri" data-portal href={target} onClick={goHome}>{isAuthenticated ? "Return to My Dashboard" : "Sign in to SILEOS"}</a>
        <button type="button" className="cx-btn sec" onClick={goBack}>Go Back</button>
      </>}
      help={<p className="cx-help">Still lost? <a href={`mailto:${supportEmail}`}>{supportEmail}</a></p>}
    />
  );
}
