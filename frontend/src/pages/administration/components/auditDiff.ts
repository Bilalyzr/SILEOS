/** Turns the stored before/after summaries into field rows. The server cuts them at 4000 characters, so a summary may not parse. */
export interface DiffRow { field: string; before: string; after: string; changed: boolean }

const words = (key: string) => key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_.]+/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());

const show = (value: unknown): string => {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.map(show).join(", ") || "—";
  if (typeof value === "object") return Object.entries(value).map(([k, v]) => `${words(k)}: ${show(v)}`).join("; ") || "—";
  return String(value);
};

function fields(summary: string | null): Record<string, unknown> | null {
  if (!summary) return {};
  try {
    const value: unknown = JSON.parse(summary);
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : { value };
  } catch {
    return null;
  }
}

/** `rows` is null when either side cannot be read as fields. */
export function diffRows(before: string | null, after: string | null): DiffRow[] | null {
  const a = fields(before), b = fields(after);
  if (!a || !b) return null;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].map((key) => {
    const row = { field: words(key), before: show(a[key]), after: show(b[key]) };
    return { ...row, changed: row.before !== row.after };
  });
}

/** Unreadable summaries are shown as words, without the braces and quotes. */
export const plainSummary = (summary: string | null) => (summary ? summary.replace(/[{}[\]"]/g, "").replace(/,/g, ", ") : "—");
