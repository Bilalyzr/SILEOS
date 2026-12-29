/**
 * DataTable: the campus workhorse table — search, filter slots, pagination,
 * skeleton loading and an empty state. Generic over the row type; columns are
 * declarative {key, header, render?}.
 */
import * as React from "react";
import { Download, Search } from "lucide-react";
import { Pagination } from "@/components/ui/pagination";
import { SkeletonRow } from "@/components/dashboard/primitives";
import { CampusOsEmpty } from "@/components/institutions/CampusOsPrimitives";
import { toCsv, downloadCsv } from "./ExportCsvButton";

export interface DataTableColumn<T> {
  key: string;
  header: string;
  /** Cell renderer; defaults to String(row[key]). */
  render?: (row: T) => React.ReactNode;
  /** Value used by the search box (defaults to the raw key value). */
  searchValue?: (row: T) => string;
  /** Column visibility filter, e.g. only show when a flag is on. */
  hide?: boolean;
  className?: string;
}

export interface DataTableFilterOption {
  label: string;
  value: string;
}

export interface DataTableFilter<T> {
  key: string;
  label: string;
  options: readonly DataTableFilterOption[];
  /** Returns true when the row passes the selected option value. */
  predicate: (row: T, value: string) => boolean;
}

export interface DataTableProps<T> {
  columns: readonly DataTableColumn<T>[];
  rows: readonly T[];
  /** Row keys searched by the search box (defaults to all column keys). */
  searchKeys?: readonly string[];
  searchPlaceholder?: string;
  filters?: readonly DataTableFilter<T>[];
  pageSize?: number;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  /** Renders an Export CSV button for the currently filtered rows. */
  exportCsv?: { filename: string };
  /** Extra toolbar actions rendered after filters (e.g. custom exports). */
  toolbarExtra?: React.ReactNode;
  /** Stable row id. */
  rowKey: (row: T) => React.Key;
  onRowClick?: (row: T) => void;
}

export function DataTable<T>({
  columns,
  rows,
  searchKeys,
  searchPlaceholder = "Search…",
  filters = [],
  pageSize = 10,
  loading = false,
  emptyTitle = "Nothing here yet",
  emptyDescription,
  exportCsv,
  toolbarExtra,
  rowKey,
  onRowClick,
}: DataTableProps<T>) {
  const [query, setQuery] = React.useState("");
  const [filterValues, setFilterValues] = React.useState<Record<string, string>>({});
  const [page, setPage] = React.useState(1);

  const filterSignature = JSON.stringify(filters.map((f) => filterValues[f.key] ?? ""));
  React.useEffect(() => {
    setPage(1);
  }, [query, rows, filterSignature]);

  const visibleColumns = columns.filter((c) => !c.hide);
  /** undefined → search across all visible column keys; [] → no search box. */
  const hasSearch = searchKeys === undefined ? visibleColumns.length > 0 : searchKeys.length > 0;

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      for (const f of filters) {
        const value = filterValues[f.key];
        if (value && value !== "all" && !f.predicate(row, value)) return false;
      }
      if (!q) return true;
      const keys = searchKeys ?? visibleColumns.map((c) => c.key);
      return keys.some((key) => {
        const custom = columns.find((c) => c.key === key)?.searchValue;
        const raw = custom ? custom(row) : String((row as Record<string, unknown>)[key] ?? "");
        return raw.toLowerCase().includes(q);
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, query, filterValues, filters, searchKeys, columns]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  /** CSV of the currently filtered rows — matches exactly what is on screen. */
  const exportFiltered = () => {
    const headers = visibleColumns.map((c) => c.header);
    const body = filtered.map((row) =>
      visibleColumns.map((c) => {
        if (c.render && c.searchValue) return c.searchValue(row);
        return (row as Record<string, unknown>)[c.key];
      }),
    );
    downloadCsv(exportCsv?.filename ?? "export", toCsv(headers, body));
  };

  return (
    <div className="space-y-3" data-testid="data-table">
      {(hasSearch || filters.length > 0 || exportCsv || toolbarExtra) && (
        <div className="flex flex-wrap items-center gap-2">
          {hasSearch && (
            <label className="relative block flex-1 min-w-52">
              <span className="sr-only">Search</span>
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full rounded-pill border border-ink-900/15 bg-limestone-50 py-2 pl-9 pr-3 text-sm text-ink-900 placeholder:text-ink-400 focus:border-ink-900/30 focus:outline-none"
              />
            </label>
          )}
          {filters.map((f) => (
            <label key={f.key} className="text-xs text-ink-600">
              <span className="sr-only">{f.label}</span>
              <select
                value={filterValues[f.key] ?? "all"}
                onChange={(e) => setFilterValues((s) => ({ ...s, [f.key]: e.target.value }))}
                className="rounded-pill border border-ink-900/15 bg-limestone-50 px-3 py-2 text-sm text-ink-900 focus:outline-none"
                aria-label={f.label}
              >
                <option value="all">{f.label}: all</option>
                {f.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {exportCsv ? (
            <button
              type="button"
              onClick={exportFiltered}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 rounded-pill border border-ink-900/15 bg-limestone-50 px-3 py-2 text-sm text-ink-900 transition-colors hover:bg-ink-900/5 disabled:cursor-not-allowed disabled:opacity-50"
              aria-label={`Export CSV (${filtered.length} rows)`}
            >
              <Download size={14} />
              Export CSV
            </button>
          ) : null}
          {toolbarExtra}
        </div>
      )}

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: Math.min(pageSize, 5) }).map((_, i) => (
            <SkeletonRow key={i} />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <CampusOsEmpty title={emptyTitle} description={emptyDescription ?? ""} />
      ) : (
        <div className="campus-table-wrap overflow-x-auto rounded-lg border border-ink-900/10">
          <table className="campus-table w-full text-left text-sm">
            <thead>
              <tr>
                {visibleColumns.map((c) => (
                  <th key={c.key} className={c.className}>
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((row) => (
                <tr
                  key={rowKey(row)}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={onRowClick ? "cursor-pointer transition-colors hover:bg-ink-900/5" : undefined}
                >
                  {visibleColumns.map((c) => (
                    <td key={c.key} className={c.className}>
                      {c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && filtered.length > pageSize ? (
        <Pagination
          currentPage={safePage}
          totalPages={totalPages}
          onPageChange={setPage}
          totalItems={filtered.length}
          pageSize={pageSize}
        />
      ) : null}
    </div>
  );
}
