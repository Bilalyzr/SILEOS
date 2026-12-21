import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusAcademics } from "@/api/campus-admin-academics";
import type { CalendarEntry } from "@/types/campus-academics";
import { Section, notify } from "../shared/kit";
import { EntryModal } from "./EntryModal";
import { TermsPanel } from "./TermsPanel";

const LABEL = { holiday: "Holiday", exam: "Exam window", event: "Event" } as const;

export function CalendarTab({ institutionId }: { institutionId: number }) {
  const qc = useQueryClient();
  const [adding, setAdding] = React.useState(false);
  const query = useQuery({ queryKey: ["desk-calendar", institutionId], queryFn: () => campusAcademics.calendar(institutionId) });
  const remove = useMutation({
    mutationFn: (id: number) => campusAcademics.deleteEntry(institutionId, id),
    onSuccess: () => { notify.ok("Removed"); void qc.invalidateQueries({ queryKey: ["desk-calendar", institutionId] }); },
    onError: notify.fail,
  });
  const columns: DataTableColumn<CalendarEntry>[] = [
    { key: "title", header: "Entry" }, { key: "kind", header: "Type", render: (e) => <Badge size="sm" variant="default">{LABEL[e.kind]}</Badge> },
    { key: "starts_on", header: "From", render: (e) => <span className="tabular-nums">{e.starts_on}</span> }, { key: "ends_on", header: "To", render: (e) => <span className="tabular-nums">{e.ends_on}</span> },
    { key: "actions", header: "", searchValue: () => "", render: (e) => <PermissionGate permission="academics.calendar.manage"><Button size="sm" variant="outline" disabled={remove.isPending} onClick={() => remove.mutate(e.id)}>Remove</Button></PermissionGate> },
  ];
  if (query.isError) return <CampusOsError message="The academic calendar could not be loaded." retry={() => void query.refetch()} />;
  return (
    <div className="space-y-8">
      <Section title="Holidays, exam windows and events" action={<PermissionGate permission="academics.calendar.manage"><Button size="sm" onClick={() => setAdding(true)}>Add entry</Button></PermissionGate>}>
        <DataTable<CalendarEntry> columns={columns} rows={query.data?.entries ?? []} loading={query.isLoading} rowKey={(e) => e.id} searchKeys={["title"]} searchPlaceholder="Search the calendar…" emptyTitle="Nothing on the calendar" emptyDescription="Add a holiday or an exam window; teachers and students see it at once." />
      </Section>
      <TermsPanel institutionId={institutionId} terms={query.data?.terms ?? []} />
      <EntryModal institutionId={institutionId} open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}
