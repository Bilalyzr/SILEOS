import * as React from "react";
import { useMutation } from "@tanstack/react-query";
import { Paperclip, X } from "lucide-react";
import { api } from "@/api/axios";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { Input } from "@/components/ui/input";
import { studentRoot } from "./student-ui";

export const PROOF_ACCEPT = "application/pdf,image/png,image/jpeg,image/webp";
export const PROOF_MAX_BYTES = 5 * 1024 * 1024;

/** Leave / OD proof: upload a PDF or image (kept private, shown to staff reviewers) or fall back to a link. */
export function ProofField({ institutionId, value, onChange }: { institutionId: number; value: string; onChange: (next: string) => void }) {
  const [fileName, setFileName] = React.useState("");
  const [localError, setLocalError] = React.useState("");
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const body = new FormData();
      body.append("file", file);
      return (await api.post<{ proof: string }>(`${studentRoot(institutionId)}/leave/proof`, body)).data;
    },
    onSuccess: (data, file) => { setFileName(file.name); onChange(data.proof); },
  });
  const pick = (file: File | undefined) => {
    setLocalError("");
    if (!file) return;
    if (file.size > PROOF_MAX_BYTES) { setLocalError("That file is larger than 5 MB."); return; }
    upload.mutate(file);
  };
  const uploaded = value.startsWith("proof:");
  const error = localError || (upload.isError ? errorMessage(upload.error, "The file could not be uploaded.") : "");

  return (
    <div>
      <label htmlFor="leave-proof-file" className="mb-1 block text-sm font-medium text-ink-700">Proof (optional)</label>
      {uploaded ? (
        <p className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          <Paperclip size={14} aria-hidden="true" /> <span className="min-w-0 flex-1 truncate">{fileName || "Proof uploaded"}</span>
          <button type="button" aria-label="Remove proof" onClick={() => { onChange(""); setFileName(""); }}><X size={14} /></button>
        </p>
      ) : (
        <input
          id="leave-proof-file" type="file" accept={PROOF_ACCEPT} disabled={upload.isPending}
          onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }}
          className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-limestone-200 file:px-3 file:py-2 file:text-sm file:font-medium"
        />
      )}
      {upload.isPending ? <p className="mt-1 text-xs text-ink-500">Uploading…</p> : null}
      {error ? <p role="alert" className="mt-1 text-sm text-rose-600">{error}</p> : null}
      {!uploaded ? (
        <details className="mt-2 text-xs text-ink-500">
          <summary className="cursor-pointer">Or paste a link instead</summary>
          <Input className="mt-1" value={value} onChange={(e) => onChange(e.target.value)} placeholder="https://..." aria-label="Proof link" />
        </details>
      ) : null}
      <p className="mt-1 text-xs text-ink-500">PDF, PNG, JPG or WEBP up to 5 MB. Only you and campus staff can open it.</p>
    </div>
  );
}
