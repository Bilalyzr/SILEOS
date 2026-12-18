import * as React from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { downloadResource } from "./courses-shared";

/** Authenticated resource download with an inline error instead of a silent failure. */
export function DownloadButton({ institutionId, resourceId, filename, label = "Download" }: { institutionId: number; resourceId: number; filename: string; label?: string }) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await downloadResource(institutionId, resourceId, filename);
    } catch (e) {
      setError(errorMessage(e, "Download failed."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void run()} aria-label={`${label} ${filename}`}>
        <Download size={14} className="mr-1" /> {busy ? "Downloading..." : label}
      </Button>
      {error ? <span role="alert" className="text-xs text-rose-600">{error} <button type="button" className="underline" onClick={() => void run()}>Retry</button></span> : null}
    </span>
  );
}
