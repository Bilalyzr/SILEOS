/** The custom onboarding values of one institution, editable by the platform owner. */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { provisioningApi, type InstitutionAttributes } from "@/api/provisioning";
import { CustomFieldInput } from "@/components/institutions/create/CustomFieldInput";
import { card, errorText } from "./format";

function Form({ data, saved }: { data: InstitutionAttributes; saved: () => void }) {
  const [values, setValues] = React.useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(data.customAttributes).map(([k, v]) => [k, String(v)])));
  const [busy, setBusy] = React.useState(false);
  const fields = data.definitions.filter((f) => !f.appliesToTypes.length || f.appliesToTypes.includes(data.type as never));
  const known = new Set(data.definitions.map((f) => f.key));
  const extras = Object.keys(values).filter((k) => !known.has(k));
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try { await provisioningApi.saveAttributes(data.institutionId, values); toast.success("Custom fields saved"); saved(); }
    catch (e) { toast.error(errorText(e, "The fields were not saved.")); }
    finally { setBusy(false); }
  };
  const change = (key: string) => (value: string) => setValues((v) => ({ ...v, [key]: value }));
  return (
    <form onSubmit={(e) => void save(e)}>
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map((f) => <CustomFieldInput key={f.id} field={f} value={values[f.key] ?? ""} onChange={change(f.key)} />)}
        {extras.map((key) => (
          <CustomFieldInput key={key} value={values[key]} onChange={change(key)}
            field={{ id: 0, key, label: key, type: "TEXT", options: [], required: false, defaultValue: null, appliesToTypes: [], position: 0, archived: false }} />
        ))}
      </div>
      {!fields.length && !extras.length ? <p className="text-sm text-ink-600">No custom fields for this institution.</p>
        : <button type="submit" disabled={busy} className="mt-3 rounded-lg bg-ink-900 px-4 py-2 text-sm font-medium text-white">Save custom fields</button>}
    </form>
  );
}

export function AttributesCard({ institutionId }: { institutionId: number }) {
  const cache = useQueryClient();
  const key = ["sileos", "attributes", institutionId];
  const query = useQuery({ queryKey: key, queryFn: () => provisioningApi.attributes(institutionId) });
  return (
    <section className={card} aria-label="Custom fields">
      <h2 className="mb-2 font-semibold">Custom fields</h2>
      {query.isError ? <p role="alert" className="text-sm text-red-600">Custom fields could not be loaded.</p> : null}
      {query.data ? <Form key={query.dataUpdatedAt} data={query.data} saved={() => void cache.invalidateQueries({ queryKey: key })} /> : null}
    </section>
  );
}
