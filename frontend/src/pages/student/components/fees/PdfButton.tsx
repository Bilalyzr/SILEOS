import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { openPdf } from "./pdf-download";

/** A button that fetches an authenticated PDF; the server's refusal reason is shown inline. */
export function PdfButton({ path, filename, children }: { path: string; filename: string; children: React.ReactNode }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    setError(await openPdf(path, filename));
    setBusy(false);
  };
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void run()}>
        {busy ? <Loader2 size={14} className="mr-1.5 animate-spin" /> : <Download size={14} className="mr-1.5" />}
        {children}
      </Button>
      {error && <span role="alert" className="max-w-xs text-xs text-rose-700">{error}</span>}
    </span>
  );
}
