import { useMemo, useState } from "react";
import type { HostelResident, MealPlan } from "@/api/campus-hostel";
import { usePermission } from "@/auth/rbac/usePermission";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { useMealPlans, useRefreshHostel, useResidents } from "../hostel-queries";
import { DIET_LABEL, tagsFromNote } from "../mess-helpers";
import { PlanBulkBar } from "./PlanBulkBar";

interface Row {
  resident: HostelResident;
  plan: MealPlan | undefined;
}

const Tags = ({ note }: { note: string }) => {
  const tags = tagsFromNote(note);
  return tags.length ? <ul className="flex flex-wrap gap-1">{tags.map((t) => <li key={t} className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">{t}</li>)}</ul> : <span className="text-ink-400">—</span>;
};

/** Tab 3: every resident with their diet and allergy tags. Residents with no plan are shown and are not counted by the mess. */
export function PlansTab({ iid }: { iid: number }) {
  const { can } = usePermission();
  const canEdit = can("hostel.mess.manage");
  const residents = useResidents(iid);
  const plans = useMealPlans(iid);
  const refresh = useRefreshHostel(iid);
  const [picked, setPicked] = useState<number[]>([]);
  const rows = useMemo<Row[]>(() => {
    const byMember = new Map((plans.data ?? []).map((p) => [p.member_id, p]));
    return (residents.data ?? []).map((resident) => ({ resident, plan: byMember.get(resident.member_id) }));
  }, [residents.data, plans.data]);
  const toggle = (id: number) => setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const columns: DataTableColumn<Row>[] = [
    ...(canEdit ? [{ key: "pick", header: "", searchValue: () => "", render: (r: Row) => <input type="checkbox" aria-label={`Select ${r.resident.name ?? "resident"}`} checked={picked.includes(r.resident.member_id)} onChange={() => toggle(r.resident.member_id)} /> }] : []),
    { key: "name", header: "Resident", render: (r) => r.resident.name ?? "—", searchValue: (r) => r.resident.name ?? "" },
    { key: "place", header: "Room", render: (r) => `${r.resident.block_name} · ${r.resident.room_number}`, searchValue: (r) => r.resident.block_name },
    { key: "diet", header: "Diet", render: (r) => (r.plan ? `${DIET_LABEL[r.plan.diet_type]}${r.plan.active ? "" : " (paused)"}` : <span className="text-ink-500">No plan, not counted</span>), searchValue: (r) => r.plan?.diet_type ?? "none" },
    { key: "note", header: "Allergy / dietary tags", render: (r) => <Tags note={r.plan?.note ?? ""} />, searchValue: (r) => r.plan?.note ?? "" },
  ];
  return (
    <div className="space-y-3">
      {canEdit && picked.length > 0 && <PlanBulkBar iid={iid} selected={picked} onClear={() => setPicked([])} onDone={() => { setPicked([]); refresh(); }} />}
      {canEdit && <button type="button" className="text-sm underline" onClick={() => setPicked(picked.length === rows.length ? [] : rows.map((r) => r.resident.member_id))}>{picked.length === rows.length && rows.length > 0 ? "Clear selection" : "Select everyone"}</button>}
      <DataTable<Row>
        columns={columns}
        rows={rows}
        rowKey={(r) => r.resident.member_id}
        loading={residents.isLoading || plans.isLoading}
        searchKeys={["name", "place", "diet", "note"]}
        searchPlaceholder="Search residents…"
        exportCsv={{ filename: "hostel-meal-plans" }}
        emptyTitle="No residents yet"
        pageSize={15}
        filters={[{ key: "diet", label: "Diet", options: [{ label: "Veg", value: "veg" }, { label: "Non-veg", value: "non_veg" }, { label: "Special", value: "special" }, { label: "No plan", value: "none" }], predicate: (r, v) => (r.plan?.diet_type ?? "none") === v }]}
      />
    </div>
  );
}
