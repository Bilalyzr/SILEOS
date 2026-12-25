/** One custom field's input, drawn from its definition. Values are kept as text. */
import { Field } from "./Fields";
import type { CustomFieldDef } from "./types";

export function CustomFieldInput({ field, value, error, onChange }: {
  field: CustomFieldDef; value: string; error?: string; onChange: (value: string) => void;
}) {
  const label = field.required ? `${field.label} *` : field.label;
  if (field.type === "SELECT" || field.type === "BOOLEAN") {
    const options = field.type === "BOOLEAN" ? [["true", "Yes"], ["false", "No"]] : field.options.map((o) => [o, o]);
    return (
      <Field label={label} error={error}>
        <select value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Not set</option>
          {options.map(([key, shown]) => <option key={key} value={key}>{shown}</option>)}
        </select>
      </Field>
    );
  }
  return (
    <Field label={label} error={error}>
      <input type={field.type === "NUMBER" ? "number" : field.type === "DATE" ? "date" : "text"} value={value} maxLength={500}
        onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}
