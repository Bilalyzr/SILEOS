import * as React from "react";
import type { CampusAdminAccount } from "@/types/subscription";
import { card, field } from "./format";

export function AdminForm({ editing, pending, onSubmit, onCancel }: {
  editing: CampusAdminAccount | null; pending: boolean; onSubmit: (body: { fullName: string; email: string }) => void; onCancel: () => void;
}) {
  const [fullName, setName] = React.useState(editing?.name ?? "");
  const [email, setEmail] = React.useState(editing?.email ?? "");
  return (
    <form className={card} aria-label={editing ? "Edit admin" : "Link an admin"} onSubmit={(e) => { e.preventDefault(); onSubmit({ fullName, email }); }}>
      <h2 className="mb-2 font-semibold">{editing ? `Edit ${editing.name}` : "Provision a campus admin"}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Full name<input required minLength={2} className={field} value={fullName} onChange={(e) => setName(e.target.value)} /></label>
        <label className="text-sm">Email<input required type="email" className={field} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      </div>
      <div className="mt-3 flex gap-2">
        <button type="submit" disabled={pending} className="rounded-lg bg-ink-900 px-4 py-2 text-sm font-medium text-white">{editing ? "Save" : "Create account"}</button>
        {editing ? <button type="button" className="text-sm underline" onClick={onCancel}>Cancel</button> : null}
      </div>
      {editing ? null : <p className="mt-2 text-xs text-ink-500">A campus has one owner and one delegate admin.</p>}
    </form>
  );
}
