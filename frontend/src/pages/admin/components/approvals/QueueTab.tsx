import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { Badge } from "@/components/ui/badge";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusAdmin } from "@/api/campus-admin-domain";
import type { ApprovalItem } from "@/types/campus-admin";
import { Pills, inr } from "../shared/kit";
import { CATEGORIES, countFor, sourceOf, type CategoryKey } from "./categories";
import { ApprovalDrawer } from "./ApprovalDrawer";

const MONEY = new Set(["concession", "refund", "expense"]);
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) : "—");

export function QueueTab({ institutionId }: { institutionId: number }) {
  const [category, setCategory] = React.useState<CategoryKey>("all");
  const [open, setOpen] = React.useState<string | null>(null);
  const query = useQuery({ queryKey: ["desk-approvals", institutionId], queryFn: () => campusAdmin.approvals(institutionId), refetchInterval: 60_000 });
  const items = query.data?.items ?? [];
  const match = CATEGORIES.find((c) => c.key === category)!.match;
  const rows = items.filter(match);
  const columns: DataTableColumn<ApprovalItem>[] = [
    { key: "title", header: "Request", render: (i) => <span className="font-medium">{i.title}</span> },
    { key: "module", header: "Module", searchValue: sourceOf, render: (i) => <Badge size="sm" variant="default">{sourceOf(i)}</Badge> },
    { key: "requested_by", header: "Requested by" },
    { key: "summary", header: "Amount / details", searchValue: (i) => i.subtitle, render: (i) => (
      <span className="tabular-nums">{MONEY.has(i.kind) ? <b>{inr(i.amount)}</b> : null}{MONEY.has(i.kind) && i.subtitle ? " · " : ""}<span className="text-ink-600">{i.subtitle}</span></span>
    ) },
    { key: "requested_at", header: "Raised", searchValue: () => "", render: (i) => <span className="tabular-nums">{when(i.requested_at)}</span> },
  ];
  if (query.isError) return <CampusOsError message="The approval queue could not be loaded." retry={() => void query.refetch()} />;
  return (
    <div className="space-y-4">
      <Pills<CategoryKey> value={category} onChange={setCategory} items={CATEGORIES.map((c) => ({ key: c.key, label: c.label, count: countFor(items, c.key) }))} />
      {query.data && category === "expense" ? <p className="text-xs text-ink-500">High value means {inr(query.data.expense_limit)} or more. Smaller expenses are under All Pending.</p> : null}
      <DataTable<ApprovalItem> columns={columns} rows={rows} loading={query.isLoading} rowKey={(i) => i.key} onRowClick={(i) => setOpen(i.key)} searchKeys={["title", "requested_by", "subtitle"]} searchPlaceholder="Search requests…" emptyTitle="Nothing waiting" emptyDescription="Every request in this category has been decided." />
      <ApprovalDrawer institutionId={institutionId} item={items.find((i) => i.key === open) ?? null} onClose={() => setOpen(null)} />
    </div>
  );
}
