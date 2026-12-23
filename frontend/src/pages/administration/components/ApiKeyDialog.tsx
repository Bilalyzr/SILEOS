/** Generate a key; the full value is shown once, right after creation. */
import * as React from "react";
import toast from "react-hot-toast";
import { governanceApi } from "@/api/governance";
import { Button } from "@/components/ui/button";
import { GlassDialog } from "@/components/ui/dialog";
import { errorText } from "../people-access/shared";
import { FIELD } from "./ui";

const SCOPES = ["students:read", "attendance:read", "fees:read", "exams:read"];

export function ApiKeyDialog({ open, institutionId, onClose, onCreated }: { open: boolean; institutionId: number; onClose: () => void; onCreated: () => void }) {
  const [name, setName] = React.useState("");
  const [scopes, setScopes] = React.useState<string[]>([]);
  const [expires, setExpires] = React.useState("");
  const [key, setKey] = React.useState("");
  const [error, setError] = React.useState("");
  const close = () => { setName(""); setScopes([]); setExpires(""); setKey(""); setError(""); onClose(); };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const made = await governanceApi.createApiKey({ name, scopes, expiresAt: expires ? `${expires}T23:59:59Z` : null }, institutionId);
      setKey(made.key);
      onCreated();
    } catch (e) {
      setError(errorText(e, "The key could not be created."));
    }
  };

  return (
    <GlassDialog open={open} onOpenChange={(o) => (o ? undefined : close())} title="Generate API Key">
      {key ? (
        <div className="space-y-3 text-sm">
          <p>Copy this key now. It is not shown again.</p>
          <p className="break-all rounded-lg bg-limestone-100 px-3 py-2 font-mono text-xs">{key}</p>
          <div className="flex gap-2">
            <Button type="button" onClick={() => void navigator.clipboard.writeText(key).then(() => toast.success("Copied"), () => toast.error("Copy it by hand"))}>Copy</Button>
            <Button type="button" variant="outline" onClick={close}>Done</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={(e) => void submit(e)} className="space-y-3 text-sm">
          <input aria-label="Key name" placeholder="Name" required minLength={2} className={FIELD} value={name} onChange={(e) => setName(e.target.value)} />
          <fieldset><legend className="text-xs text-ink-600">Scopes</legend>
            {SCOPES.map((s) => (
              <label key={s} className="mr-3 inline-flex items-center gap-1">
                <input type="checkbox" checked={scopes.includes(s)} onChange={(e) => setScopes(e.target.checked ? [...scopes, s] : scopes.filter((x) => x !== s))} />{s}
              </label>
            ))}
          </fieldset>
          <label className="block">Expires (optional)<input type="date" className={FIELD} value={expires} onChange={(e) => setExpires(e.target.value)} /></label>
          {error ? <p role="alert" className="text-red-600">{error}</p> : null}
          <Button type="submit">Generate</Button>
        </form>
      )}
    </GlassDialog>
  );
}
