/** Official identity, contacts, logo and seal. */
import * as React from "react";
import { Button } from "@/components/ui/button";
import type { InstitutionProfile } from "@/types/governance";
import { useProfile } from "./useProfile";

type TextKey = "name" | "code" | "affiliationNo" | "supportEmail" | "supportPhone" | "address" | "logoUrl" | "officialSealUrl";
const FIELDS: [TextKey, string][] = [
  ["name", "Institution name"], ["code", "Code"], ["affiliationNo", "Affiliation / University registration no."],
  ["supportEmail", "Contact email"], ["supportPhone", "Contact phone"], ["address", "Address"], ["logoUrl", "Logo URL"], ["officialSealUrl", "Official seal URL"],
];

export function IdentityTab({ institutionId }: { institutionId: number }) {
  const { query, save } = useProfile(institutionId);
  const [form, setForm] = React.useState<InstitutionProfile | null>(null);
  const [pending, setPending] = React.useState(false);
  const value = form ?? query.data;
  if (query.isError) return <p role="alert" className="text-sm text-red-600">The profile could not be loaded.</p>;
  if (!value) return <p className="text-sm text-ink-500">Loading profile…</p>;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setPending(true);
    if (await save(value, "Profile saved")) setForm(null);
    setPending(false);
  };
  const preview = (label: string, url: string) => (
    <figure className="rounded-xl border border-ink-900/10 bg-white p-3 text-center">
      <div className="flex h-28 items-center justify-center text-xs text-ink-500">
        {url ? <img src={url} alt={label} className="max-h-full max-w-full object-contain" /> : `No ${label.toLowerCase()}`}
      </div>
      <figcaption className="mt-1 text-xs font-medium text-ink-700">{label}</figcaption>
    </figure>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
      <form onSubmit={(e) => void submit(e)} className="grid gap-3 rounded-xl border border-ink-900/10 bg-white p-4 sm:grid-cols-2">
        {FIELDS.map(([key, label]) => (
          <label key={key} className="text-xs font-medium text-ink-600">{label}
            <input value={value[key]} required={key === "name"} onChange={(e) => setForm({ ...value, [key]: e.target.value })}
              className="mt-1 w-full rounded-lg border border-ink-900/10 px-3 py-2 text-sm font-normal text-ink-900" />
          </label>
        ))}
        <div className="sm:col-span-2"><Button type="submit" disabled={pending || !form}>Save identity</Button></div>
      </form>
      <aside className="space-y-3">
        {preview("Logo", value.logoUrl)}
        {preview("Official seal", value.officialSealUrl)}
        <p className="text-xs text-ink-600">
          Intended for Fee Receipts, Exam Hall Tickets, QR Bus Passes and Bonafide Certificates. These documents do not print the logo or seal yet; saving here stores them.
        </p>
      </aside>
    </div>
  );
}
