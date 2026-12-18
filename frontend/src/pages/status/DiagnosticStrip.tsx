import { useState } from "react";

/** Bottom strip of the status card: code, path, timestamp and a copy-reference button for IT support. */
export function DiagnosticStrip({ code, path, now }: { code: string; path: string; now: Date }) {
  const [copied, setCopied] = useState(false);
  const stamp = now.toISOString().replace("T", " ").slice(0, 19) + " UTC";
  const reference = `SILEOS-${code.replace(/\D/g, "")}-${now.toISOString().replace(/\D/g, "").slice(0, 14)}-${path || "/"}`;

  const copy = async () => {
    try { await navigator.clipboard.writeText(reference); } catch {
      const area = document.createElement("textarea");
      area.value = reference; document.body.appendChild(area); area.select();
      try { document.execCommand("copy"); } finally { document.body.removeChild(area); }
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="sl-diag" data-testid="sl-diag">
      <span className="sl-diag-code">{code}</span>
      <span className="sl-diag-path" title={path}>{path || "/"}</span>
      <time dateTime={now.toISOString()}>{stamp}</time>
      <button type="button" className="sl-copy" onClick={() => void copy()} aria-label="Copy error reference">{copied ? "Copied" : "Copy reference"}</button>
    </div>
  );
}
