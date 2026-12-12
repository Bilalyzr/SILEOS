import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Filter, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

export type FilterOption = { value: string; label: string };

/** One control in the bar. `key` is the filter's name in the URL. */
export type FilterControl =
  | { kind: "select"; key: string; label: string; options: FilterOption[] }
  | { kind: "search"; key: string; label: string; placeholder?: string }
  | { kind: "date"; key: string; label: string; max?: string };

function SearchBox({ control, value, onChange }: { control: Extract<FilterControl, { kind: "search" }>; value: string; onChange: (value: string) => void }) {
  const [text, setText] = useState(value);
  const delayed = useDebouncedValue(text, 300);
  const sent = useRef(value);
  // Type freely; the filter (and the URL) update once typing pauses.
  useEffect(() => {
    if (delayed !== sent.current) {
      sent.current = delayed;
      onChange(delayed);
    }
  }, [delayed, onChange]);
  // The value changed from outside (clear all, back button): follow it.
  useEffect(() => {
    if (value !== sent.current) {
      sent.current = value;
      setText(value);
    }
  }, [value]);
  return (
    <label className="campus-filter-field campus-filter-search">
      <span>{control.label}</span>
      <span className="campus-filter-input">
        <Search size={14} aria-hidden="true" />
        <input type="search" aria-label={control.label} placeholder={control.placeholder} value={text} onChange={(event) => setText(event.target.value)} />
      </span>
    </label>
  );
}

/**
 * The one filter bar for Campus OS dashboards and sections. Controls are declared by the page;
 * values live in the URL (see useUrlFilters). Filters that differ from their default show as
 * removable chips, with "Clear all" and a "Showing N of M" line.
 */
export function CampusFilterBar({
  controls,
  values,
  defaults,
  onChange,
  onClear,
  shown,
  total,
  noun = "results",
  actions,
}: {
  controls: FilterControl[];
  values: Record<string, string>;
  defaults: Record<string, string>;
  onChange: (patch: Record<string, string>) => void;
  onClear: () => void;
  /** With `total`, adds the "Showing N of M" line. */
  shown?: number;
  total?: number;
  noun?: string;
  /** Export menu or other buttons, shown at the right. */
  actions?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const chips = controls
    .filter((control) => values[control.key] !== defaults[control.key])
    .map((control) => {
      const value = values[control.key];
      const text = control.kind === "select" ? (control.options.find((o) => o.value === value)?.label ?? value) : control.kind === "date" ? value : `“${value}”`;
      return { key: control.key, label: control.label, text };
    });
  return (
    <div className="campus-filter-bar" data-open={open}>
      <div className="campus-filter-row">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="campus-filter-toggle"
          leftIcon={<Filter size={14} />}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          Filters{chips.length ? ` (${chips.length})` : ""}
        </Button>
        <div className="campus-filter-controls">
          {controls.map((control) =>
            control.kind === "search" ? (
              <SearchBox key={control.key} control={control} value={values[control.key]} onChange={(value) => onChange({ [control.key]: value.trim() })} />
            ) : control.kind === "date" ? (
              <label className="campus-filter-field" key={control.key}>
                <span>{control.label}</span>
                <input className="campus-select" type="date" aria-label={control.label} max={control.max} value={values[control.key]} onChange={(event) => onChange({ [control.key]: event.target.value })} />
              </label>
            ) : (
              <label className="campus-filter-field" key={control.key}>
                <span>{control.label}</span>
                <select className="campus-select" aria-label={control.label} value={values[control.key]} onChange={(event) => onChange({ [control.key]: event.target.value })}>
                  {control.options.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            ),
          )}
        </div>
        {actions && <div className="campus-filter-actions">{actions}</div>}
      </div>
      {(chips.length > 0 || total !== undefined) && (
        <div className="campus-filter-summary">
          {chips.length > 0 && (
            <ul className="campus-filter-chips" aria-label="Active filters">
              {chips.map((chip) => (
                <li key={chip.key}>
                  <button type="button" className="campus-filter-chip" aria-label={`Remove filter ${chip.label}: ${chip.text}`} onClick={() => onChange({ [chip.key]: defaults[chip.key] })}>
                    <span>
                      {chip.label}: <strong>{chip.text}</strong>
                    </span>
                    <X size={12} aria-hidden="true" />
                  </button>
                </li>
              ))}
              <li>
                <button type="button" className="campus-filter-clear" onClick={onClear}>
                  Clear all
                </button>
              </li>
            </ul>
          )}
          {total !== undefined && (
            <p className="campus-filter-count" role="status" aria-live="polite">
              Showing {shown ?? total} of {total} {noun}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
