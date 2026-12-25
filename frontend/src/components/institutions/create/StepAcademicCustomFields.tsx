/** Step 2: academic and regional settings, plus the Superadmin's own onboarding fields. */
import * as React from "react";
import { words } from "@/pages/superadmin/subscription/format";
import { CustomFieldInput } from "./CustomFieldInput";
import { FieldTemplateDrawer } from "./FieldTemplateDrawer";
import { Field, Heading } from "./Fields";
import { fieldsFor, WEEKDAYS, type StepProps, type WizardForm } from "./types";

export function StepAcademicCustomFields({ form, set, errors, config, reload }: StepProps & { reload: () => Promise<unknown> }) {
  const [managing, setManaging] = React.useState(false);
  const input = (key: "academicYear" | "academicYearStart" | "academicYearEnd" | "affiliationCode" | "minAttendancePct", label: string, type = "text") => (
    <Field label={label} error={errors[key]}>
      <input type={type} value={form[key]} onChange={(e) => set({ [key]: e.target.value } as Partial<WizardForm>)} />
    </Field>
  );
  const pick = (key: "timezone" | "currency" | "dateFormat" | "termStructure" | "gradingScalePreset", label: string, options: [string, string][]) => (
    <Field label={label}>
      <select value={form[key]} onChange={(e) => set({ [key]: e.target.value } as Partial<WizardForm>)}>
        {options.map(([value, shown]) => <option key={value} value={value}>{shown}</option>)}
      </select>
    </Field>
  );
  const same = (values: string[]) => values.map((v) => [v, v] as [string, string]);
  const extra = (index: number, patch: Partial<{ key: string; value: string }>) => set({ extras: form.extras.map((e, i) => (i === index ? { ...e, ...patch } : e)) });
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {input("academicYear", "Academic year")}
        {input("academicYearStart", "Year starts", "date")}
        {input("academicYearEnd", "Year ends", "date")}
        {pick("timezone", "Timezone", same(config.timezones))}
        {pick("currency", "Currency", same(config.currencies))}
        {pick("dateFormat", "Date format", same(["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"]))}
        {pick("termStructure", "Term structure", [["ANNUAL", "Annual"], ["SEMESTER", "Semester"], ["TRIMESTER", "Trimester"]])}
        {input("minAttendancePct", "Minimum attendance %", "number")}
        {pick("gradingScalePreset", "Grading scale", [["PERCENTAGE", "Percentage"], ["CGPA_10", "CGPA (10 point)"], ["LETTER", "Letter grades"]])}
        {input("affiliationCode", "Affiliation / board no.")}
      </div>
      <fieldset>
        <legend className="mb-1 text-sm font-medium text-[#0F172A]">Working days</legend>
        <div className="flex flex-wrap gap-2">
          {WEEKDAYS.map((day) => {
            const on = form.workingDays.includes(day);
            return (
              <button key={day} type="button" aria-pressed={on} onClick={() => set({ workingDays: WEEKDAYS.filter((d) => (d === day ? !on : form.workingDays.includes(d))) })}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${on ? "border-[#EA580C] bg-orange-50 text-[#EA580C]" : "border-slate-200 text-slate-600"}`}>
                {words(day)}
              </button>
            );
          })}
        </div>
        {errors.workingDays ? <p role="alert" className="mt-1 text-xs text-red-600">{errors.workingDays}</p> : null}
      </fieldset>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading>Custom fields</Heading>
        <button type="button" className="text-sm font-medium text-[#EA580C] underline" onClick={() => setManaging((v) => !v)}>
          {managing ? "Close field template" : "Manage field template"}
        </button>
      </div>
      {managing ? <FieldTemplateDrawer fields={config.customFields} changed={reload} /> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        {fieldsFor(config, form.type).map((f) => (
          <CustomFieldInput key={f.id} field={f} value={form.attributes[f.key] ?? f.defaultValue ?? ""} error={errors[`custom.${f.key}`]}
            onChange={(value) => set({ attributes: { ...form.attributes, [f.key]: value } })} />
        ))}
      </div>
      {form.extras.map((e, i) => (
        <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
          <Field label="Field name"><input value={e.key} maxLength={60} onChange={(ev) => extra(i, { key: ev.target.value })} /></Field>
          <Field label="Value"><input value={e.value} maxLength={500} onChange={(ev) => extra(i, { value: ev.target.value })} /></Field>
          <button type="button" className="pb-2 text-sm text-red-600" onClick={() => set({ extras: form.extras.filter((_, x) => x !== i) })}>Remove</button>
        </div>
      ))}
      <button type="button" className="text-sm font-medium text-[#EA580C]" onClick={() => set({ extras: [...form.extras, { key: "", value: "" }] })}>
        + Add custom field for this institution
      </button>
    </div>
  );
}
