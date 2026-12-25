/** Manage the onboarding field template: add, rename, require, reorder and retire fields. */
import * as React from "react";
import toast from "react-hot-toast";
import { provisioningApi } from "@/api/provisioning";
import { Button } from "@/components/ui/button";
import { errorText, words } from "@/pages/superadmin/subscription/format";
import { Check, Field, Heading } from "./Fields";
import { slugify, TYPES, type CustomFieldDef, type CustomFieldInput, type InstitutionType } from "./types";

const KINDS = ["TEXT", "NUMBER", "SELECT", "DATE", "BOOLEAN"] as const;
const blank = { label: "", type: "TEXT" as CustomFieldInput["type"], options: "", required: false, defaultValue: "", appliesTo: [] as InstitutionType[] };

export function FieldTemplateDrawer({ fields, changed }: { fields: CustomFieldDef[]; changed: () => Promise<unknown> }) {
  const [draft, setDraft] = React.useState(blank);
  const [busy, setBusy] = React.useState(false);
  const run = async (action: () => Promise<unknown>, done: () => void = () => {}) => {
    setBusy(true);
    try { await action(); await changed(); done(); }
    catch (e) { toast.error(errorText(e, "The field was not saved.")); }
    finally { setBusy(false); }
  };
  const add = () => {
    const key = slugify(draft.label).replace(/-/g, "_").replace(/^[^a-z]+/, "").slice(0, 40);
    if (key.length < 2) { toast.error("Give the field a name starting with a letter."); return; }
    void run(() => provisioningApi.addField({
      key, label: draft.label.trim(), type: draft.type, required: draft.required, defaultValue: draft.defaultValue || null,
      options: draft.type === "SELECT" ? draft.options.split(",").map((o) => o.trim()).filter(Boolean) : [], appliesToTypes: draft.appliesTo,
    }), () => setDraft(blank));
  };
  const move = (index: number, step: -1 | 1) => {
    const order = [...fields];
    [order[index], order[index + step]] = [order[index + step], order[index]];
    void run(() => Promise.all(order.map((f, position) => provisioningApi.updateField(f.id, { position }))));
  };
  return (
    <section aria-label="Field template" className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <Heading>Fields used for every new institution</Heading>
      <ul className="divide-y divide-slate-200 text-sm">
        {fields.map((f, i) => (
          <li key={f.id} className="flex flex-wrap items-center gap-2 py-2">
            <input aria-label={`Label of ${f.key}`} defaultValue={f.label} className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2 py-1"
              onBlur={(e) => { const label = e.target.value.trim(); if (label.length > 1 && label !== f.label) void run(() => provisioningApi.updateField(f.id, { label })); }} />
            <span className="text-xs text-slate-500">{words(f.type)}</span>
            <label className="text-xs"><input type="checkbox" checked={f.required} disabled={busy} onChange={(e) => void run(() => provisioningApi.updateField(f.id, { required: e.target.checked }))} /> Required</label>
            <button type="button" aria-label={`Move ${f.label} up`} disabled={busy || i === 0} onClick={() => move(i, -1)}>↑</button>
            <button type="button" aria-label={`Move ${f.label} down`} disabled={busy || i === fields.length - 1} onClick={() => move(i, 1)}>↓</button>
            <button type="button" className="text-xs text-red-600 underline" disabled={busy} onClick={() => void run(() => provisioningApi.archiveField(f.id))}>Archive</button>
          </li>
        ))}
        {!fields.length ? <li className="py-2 text-slate-500">No custom fields yet.</li> : null}
      </ul>
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="New field name"><input value={draft.label} maxLength={80} onChange={(e) => setDraft({ ...draft, label: e.target.value })} /></Field>
        <Field label="Field type">
          <select value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value as CustomFieldInput["type"] })}>
            {KINDS.map((k) => <option key={k} value={k}>{words(k)}</option>)}
          </select>
        </Field>
        {draft.type === "SELECT" ? <Field label="Options (comma separated)"><input value={draft.options} onChange={(e) => setDraft({ ...draft, options: e.target.value })} /></Field> : null}
        <Field label="Default value"><input value={draft.defaultValue} maxLength={500} onChange={(e) => setDraft({ ...draft, defaultValue: e.target.value })} /></Field>
      </div>
      <fieldset className="flex flex-wrap gap-3 text-xs"><legend className="mb-1 text-slate-500">Applies to (none ticked means every type)</legend>
        {TYPES.map((t) => (
          <label key={t}><input type="checkbox" checked={draft.appliesTo.includes(t)}
            onChange={(e) => setDraft({ ...draft, appliesTo: e.target.checked ? [...draft.appliesTo, t] : draft.appliesTo.filter((x) => x !== t) })} /> {words(t)}</label>
        ))}
      </fieldset>
      <Check label="Required" checked={draft.required} onChange={(required) => setDraft({ ...draft, required })} />
      <Button type="button" variant="outline" loading={busy} onClick={add}>Add field to template</Button>
    </section>
  );
}
