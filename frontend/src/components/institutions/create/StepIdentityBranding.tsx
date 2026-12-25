/** Step 1: name, type, web address, branding and contact. */
import * as React from "react";
import toast from "react-hot-toast";
import { uploadImage } from "@/api/upload";
import { words } from "@/pages/superadmin/subscription/format";
import { Field, Heading } from "./Fields";
import { slugify, TYPES, type InstitutionType, type StepProps, type WizardForm } from "./types";
import type { SlugState } from "./validation";

const SLUG_HINT: Record<SlugState, string> = { idle: "Letters, numbers and hyphens.", checking: "Checking…", free: "Available.", taken: "Already taken." };

export function StepIdentityBranding({ form, set, errors, slugState }: StepProps & { slugState: SlugState }) {
  const [uploading, setUploading] = React.useState(false);
  const text = (key: "name" | "code" | "about" | "contactEmail" | "contactPhone" | "website") => ({
    value: form[key], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set({ [key]: e.target.value } as Partial<WizardForm>),
  });
  const address = (key: keyof WizardForm["address"], label: string, className = "") => (
    <Field label={label} className={className}>
      <input value={form.address[key]} maxLength={key === "line1" ? 120 : 60} onChange={(e) => set({ address: { ...form.address, [key]: e.target.value } })} />
    </Field>
  );
  const upload = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    try {
      const saved = await uploadImage(file);
      set({ logoUrl: new URL(saved.file_url, window.location.origin).href });
    } catch {
      toast.error("The logo could not be uploaded.");
    } finally {
      setUploading(false);
    }
  };
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Institution name" error={errors.name} className="sm:col-span-2">
          <input value={form.name} maxLength={160} autoFocus placeholder="e.g. Greenwood College"
            onChange={(e) => set({ name: e.target.value, ...(form.slugTouched ? {} : { slug: slugify(e.target.value) }) })} />
        </Field>
        <Field label="Institution type">
          <select value={form.type} onChange={(e) => set({ type: e.target.value as InstitutionType })}>
            {TYPES.map((t) => <option key={t} value={t}>{words(t)}</option>)}
          </select>
        </Field>
        <Field label="Short code"><input {...text("code")} maxLength={24} placeholder="e.g. GWC" /></Field>
        <Field label="Web address name" error={errors.slug} hint={SLUG_HINT[slugState]} className="sm:col-span-2">
          <input value={form.slug} maxLength={70} onChange={(e) => set({ slug: e.target.value.toLowerCase(), slugTouched: true })} />
        </Field>
      </div>
      <Heading>Branding</Heading>
      <div className="grid items-start gap-3 sm:grid-cols-[1fr_auto_auto]">
        <Field label="Logo" hint={uploading ? "Uploading…" : "PNG, JPG or WebP."}>
          <input type="file" accept="image/png,image/jpeg,image/webp" disabled={uploading} onChange={(e) => void upload(e.target.files?.[0])} />
        </Field>
        <div className="grid h-16 w-16 place-items-center overflow-hidden rounded-xl border border-slate-200 text-xs text-slate-400">
          {form.logoUrl ? <img src={form.logoUrl} alt="Logo preview" className="max-h-full max-w-full object-contain" /> : "No logo"}
        </div>
        <Field label="Accent colour" error={errors.accentColor}>
          <input type="color" value={form.accentColor} className="h-10 w-24 p-1" onChange={(e) => set({ accentColor: e.target.value })} />
        </Field>
      </div>
      <Heading>Contact and address</Heading>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Contact email" error={errors.contactEmail}><input type="email" {...text("contactEmail")} maxLength={254} /></Field>
        <Field label="Contact phone"><input type="tel" {...text("contactPhone")} maxLength={30} /></Field>
        <Field label="Website" error={errors.website} className="sm:col-span-2"><input {...text("website")} maxLength={200} placeholder="https://" /></Field>
        {address("line1", "Street address", "sm:col-span-2")}
        {address("city", "City")}
        {address("state", "State")}
        {address("country", "Country")}
        {address("postalCode", "Postal code")}
        <Field label="About your institution" className="sm:col-span-2">
          <textarea {...text("about")} maxLength={1000} rows={3} placeholder="What makes your learning community special?" />
        </Field>
      </div>
    </div>
  );
}
