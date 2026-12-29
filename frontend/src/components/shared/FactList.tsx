/** A readable summary of an API object: labelled figures and short tables, never raw JSON. */
type Value = unknown;

const label = (key: string) => key.replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^\w/, (c) => c.toUpperCase());
const isRow = (v: Value): v is Record<string, Value> => !!v && typeof v === "object" && !Array.isArray(v);
const text = (v: Value) => (v === null || v === undefined || v === "" ? "—" : typeof v === "boolean" ? (v ? "Yes" : "No") : String(v));

function Table({ rows }: { rows: Record<string, Value>[] }) {
  const columns = Object.keys(rows[0]).filter((k) => !rows.some((r) => r[k] !== null && typeof r[k] === "object")).slice(0, 6);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="text-ink-500"><tr>{columns.map((c) => <th key={c} className="py-1 pr-3 font-medium">{label(c)}</th>)}</tr></thead>
        <tbody>
          {rows.slice(0, 50).map((r, i) => (
            <tr key={i} className="border-t border-ink-900/10">{columns.map((c) => <td key={c} className="py-1 pr-3">{text(r[c])}</td>)}</tr>
          ))}
        </tbody>
      </table>
      {rows.length > 50 && <p className="mt-1 text-xs text-ink-500">Showing 50 of {rows.length}.</p>}
    </div>
  );
}

export function FactList({ data }: { data: Value }) {
  if (data === undefined) return <p className="text-sm text-ink-500">Loading…</p>;
  if (Array.isArray(data)) {
    if (data.length === 0) return <p className="text-sm text-ink-500">Nothing recorded yet.</p>;
    return isRow(data[0]) ? <Table rows={data as Record<string, Value>[]} /> : <p className="text-sm">{data.map(text).join(", ")}</p>;
  }
  if (!isRow(data)) return <p className="text-sm">{text(data)}</p>;
  const entries = Object.entries(data);
  const simple = entries.filter(([, v]) => v === null || typeof v !== "object");
  const nested = entries.filter(([, v]) => v !== null && typeof v === "object");
  return (
    <div className="space-y-4 rounded-lg border border-ink-900/10 bg-white p-4 text-ink-700">
      {simple.length > 0 && (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {simple.map(([k, v]) => <div key={k}><dt className="text-xs text-ink-500">{label(k)}</dt><dd className="font-semibold">{text(v)}</dd></div>)}
        </dl>
      )}
      {nested.map(([k, v]) => <section key={k}><h3 className="mb-1 text-sm font-semibold">{label(k)}</h3><FactList data={v} /></section>)}
    </div>
  );
}
