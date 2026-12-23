/** Branch registry for multi-campus readiness. */
import * as React from "react";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import type { Campus } from "@/types/governance";
import { useProfile } from "./useProfile";

const EMPTY: Campus = { code: "", name: "", city: "", head: "", status: "ACTIVE" };
const FIELDS = [["code", "Branch code"], ["name", "Name"], ["city", "City"], ["head", "Principal / Admin head"]] as const;

export function CampusesTab({ institutionId }: { institutionId: number }) {
  const { query, save } = useProfile(institutionId);
  const [draft, setDraft] = React.useState<Campus>(EMPTY);
  const profile = query.data;
  if (query.isError) return <p role="alert" className="text-sm text-red-600">Branches could not be loaded.</p>;

  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    if (profile && (await save({ ...profile, campuses: [...profile.campuses, draft] }, "Branch added"))) setDraft(EMPTY);
  };
  const flip = (campus: Campus) => profile && void save({ ...profile, campuses: profile.campuses.map((c) =>
    c.id === campus.id ? { ...c, status: c.status === "ACTIVE" ? "INACTIVE" : "ACTIVE" } : c) }, "Branch updated");

  const columns: DataTableColumn<Campus>[] = [
    { key: "code", header: "Branch code" }, { key: "name", header: "Name" }, { key: "city", header: "City" },
    { key: "head", header: "Principal / Admin head", render: (c) => c.head || "—" },
    { key: "students", header: "Active students", render: () => <span title="Students are not linked to branches yet">—</span> },
    { key: "status", header: "Status", render: (c) => (
      <button type="button" role="switch" aria-checked={c.status === "ACTIVE"} aria-label={`${c.name} active`} onClick={() => flip(c)}
        className={`rounded-full px-2.5 py-1 text-xs font-medium ${c.status === "ACTIVE" ? "bg-emerald-100 text-emerald-800" : "bg-ink-900/10 text-ink-600"}`}>
        {c.status === "ACTIVE" ? "Active" : "Inactive"}
      </button>
    ) },
  ];

  return (
    <div className="space-y-3">
      <form onSubmit={(e) => void add(e)} className="flex flex-wrap gap-2 rounded-xl border border-ink-900/10 bg-white p-3">
        {FIELDS.map(([key, label]) => (
          <input key={key} aria-label={label} placeholder={label} value={draft[key] ?? ""} required={key === "code" || key === "name"}
            minLength={key === "name" ? 2 : undefined} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
            className="rounded-lg border border-ink-900/10 px-3 py-2 text-sm" />
        ))}
        <Button type="submit" disabled={!profile}>Add branch</Button>
      </form>
      <DataTable<Campus> rows={profile?.campuses ?? []} columns={columns} loading={query.isLoading} rowKey={(c) => c.id ?? c.code}
        searchKeys={["code", "name", "city"]} emptyTitle="No branches yet" />
      <p className="text-xs text-ink-500">Active student counts show “—” because students are not linked to branches yet.</p>
    </div>
  );
}
