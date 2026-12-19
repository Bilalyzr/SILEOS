import * as React from "react";
import { Paperclip } from "lucide-react";
import { api } from "@/api/axios";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";

/** A notice attachment is an https link, or a file the teacher uploaded (`notice:<name>`) that opens only through the authenticated API. */
export function NoticeAttachment({ institutionId, value }: { institutionId: number; value?: string | null }) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  if (!value) return null;
  if (value.startsWith("https://")) {
    return <a href={value} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-copper-550 underline"><Paperclip size={14} /> Open attachment</a>;
  }
  if (!value.startsWith("notice:")) return null;
  const open = async () => {
    setBusy(true); setError("");
    try {
      const res = await api.get<Blob>(`/institutions/${institutionId}/notice-files/${value.slice(7)}`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      window.open(url, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      setError(errorMessage(e, "Could not open the attachment."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="inline-flex flex-col">
      <button type="button" className="inline-flex items-center gap-1 text-left text-sm text-copper-550 underline" disabled={busy} onClick={() => void open()}><Paperclip size={14} /> {busy ? "Opening…" : "Open attachment"}</button>
      {error ? <span role="alert" className="text-xs text-rose-600">{error}</span> : null}
    </span>
  );
}
