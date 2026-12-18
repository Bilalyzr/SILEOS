import { Fragment, useRef, useState, type ReactNode } from "react";
import "../status.css";
import "./cosmos.css";
import { DiagnosticStrip } from "../DiagnosticStrip";
import { SileosMark } from "../SileosMark";
import { ConstellationChart } from "./ConstellationChart";
import { CoordReadout } from "./CoordReadout";
import { CosmosCanvas } from "./CosmosCanvas";
import type { Palette } from "./field-engine";

export interface CosmosSceneProps {
  /** The numerals the starlight forms: "404" or "503". */
  code: "404" | "503" | "ERR";
  diagCode: string;
  eyebrow: string;
  /** "live" pulses the dot while reconnecting; "ok" is emerald; "plain" is steady. */
  eyebrowTone?: "plain" | "live" | "ok";
  headline: string;
  sub: string;
  /** Extra line(s) between the copy and the buttons (the missing path, a countdown ...). */
  extra?: ReactNode;
  /** Buttons. Mark the primary one with data-portal so reaching for it re-forms the infinity loop. */
  actions: ReactNode;
  help?: ReactNode;
  variant?: "lost" | "down" | "ok";
  palette?: Palette;
  /** Increment to ripple the scene (one per connection check). */
  signal?: number;
  role?: "alert" | "status";
  srText: string;
  /** Delay before the copy starts to reveal, in seconds (the star-gathering stage). */
  path?: string;
}

/**
 * The shared cinematic scene behind the 404, the 503 and every crash screen: star chart, gathering
 * starlight, staggered message, always-visible actions and the diagnostic strip.
 */
export function CosmosScene(p: CosmosSceneProps) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const [portal, setPortal] = useState(false);
  const [now] = useState(() => new Date());
  const path = p.path ?? (typeof window !== "undefined" ? window.location.pathname : "/");
  const ok = p.variant === "ok";
  const reach = (e: React.SyntheticEvent) => setPortal(!!(e.target as HTMLElement).closest("[data-portal]"));
  return (
    <div className={`sileos-cosmos${ok ? " is-ok" : ""}`} data-testid="sileos-status">
      <ConstellationChart variant={p.variant ?? "lost"} />
      <CosmosCanvas anchorRef={anchorRef} text={p.code} portal={portal || ok} palette={p.palette ?? "copper"} signal={p.signal} />
      <div className="cx-vignette" aria-hidden="true" />
      <p className="cx-sr" role={p.role ?? "alert"}>{p.srText}</p>
      <div className="cx-ui">
        <header className="cx-top">
          <span className="cx-brand"><SileosMark /><span className="cx-wordmark">SILEOS</span></span>
          <span className={`cx-eyebrow ${p.eyebrowTone ?? "plain"}`}><i aria-hidden="true" />{p.eyebrow}</span>
        </header>
        <div className="cx-anchor" ref={anchorRef} />
        <main className="cx-copy">
          <h1 className="cx-title">
            {p.headline.split(" ").map((word, i) => (
              <Fragment key={`${word}-${i}`}>
                <span className="cx-word" style={{ animationDelay: `${2.5 + i * 0.1}s` }}>{word}</span>{" "}
              </Fragment>
            ))}
          </h1>
          <p className="cx-sub">{p.sub}</p>
          {p.extra}
          <div className="cx-actions" onMouseOver={reach} onMouseLeave={() => setPortal(false)} onFocus={reach} onBlur={() => setPortal(false)}>{p.actions}</div>
          {p.help}
        </main>
        <footer className="cx-foot">
          <DiagnosticStrip code={p.diagCode} path={path} now={now} />
          <CoordReadout />
        </footer>
      </div>
    </div>
  );
}
