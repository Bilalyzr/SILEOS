import * as React from "react";
import { Download, ExternalLink } from "lucide-react";
import { api } from "@/api/axios";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";

const PILL = "inline-flex shrink-0 items-center gap-1 rounded-full border border-ink-900/15 bg-limestone-50 px-3 py-1.5 text-sm text-ink-700 hover:bg-ink-900/5";

/** A material is an https link, or a file the teacher uploaded (`material:<name>`) that opens only through the authenticated API. */
export function OpenMaterial({ institutionId, fileUrl, type }: { institutionId: number; fileUrl: string; type: string }) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const label = type === "LINK" ? <><ExternalLink size={14} /> Open</> : <><Download size={14} /> Download</>;
  if (!fileUrl.startsWith("material:")) {
    return <a href={fileUrl} target="_blank" rel="noopener noreferrer" className={PILL}>{label}</a>;
  }
  const open = async () => {
    setBusy(true); setError("");
    try {
      const res = await api.get<Blob>(`/institutions/${institutionId}/course-materials/files/${fileUrl.slice(9)}`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      window.open(url, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      setError(errorMessage(e, "Could not open the file."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="inline-flex flex-col items-end">
      <button type="button" className={PILL} disabled={busy} onClick={() => void open()}>{busy ? "Opening…" : label}</button>
      {error ? <span role="alert" className="text-xs text-rose-600">{error}</span> : null}
    </span>
  );
}
