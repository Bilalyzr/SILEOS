import * as React from "react";
import { api } from "@/api/axios";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { studentRoot } from "./student-ui";

/** Opens an uploaded proof through the authenticated API (never a public URL), or the https link a student pasted. */
export function ProofLink({ institutionId, proofFile, link }: { institutionId: number; proofFile?: string | null; link?: string | null }) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  if (link) return <a href={link} target="_blank" rel="noopener noreferrer" className="text-copper-550 underline">Open link</a>;
  if (!proofFile) return <span>—</span>;
  const open = async () => {
    setBusy(true); setError("");
    try {
      const res = await api.get<Blob>(`${studentRoot(institutionId)}/leave/proof/${proofFile}`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      window.open(url, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      setError(errorMessage(e, "Could not open the proof."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="inline-flex flex-col">
      <button type="button" className="text-left text-copper-550 underline" disabled={busy} onClick={() => void open()}>{busy ? "Opening…" : "View proof"}</button>
      {error ? <span role="alert" className="text-xs text-rose-600">{error}</span> : null}
    </span>
  );
}
