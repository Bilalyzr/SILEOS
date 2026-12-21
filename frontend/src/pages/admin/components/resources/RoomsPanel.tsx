import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { CampusOsError } from "@/components/institutions/CampusOsPrimitives";
import { campusOps } from "@/api/campus-admin-ops";
import type { Room } from "@/types/campus-ops";
import { Section } from "../shared/kit";
import { RoomModal } from "./RoomModal";

const KIND = { LAB: "Lab", SMART_CLASSROOM: "Smart classroom", SEMINAR_HALL: "Seminar hall" } as const;

export function RoomsPanel({ institutionId }: { institutionId: number }) {
  const [editing, setEditing] = React.useState<Room | "new" | null>(null);
  const query = useQuery({ queryKey: ["desk-rooms", institutionId], queryFn: () => campusOps.rooms(institutionId) });
  const columns: DataTableColumn<Room>[] = [
    { key: "name", header: "Room" }, { key: "kind", header: "Type", searchValue: (r) => KIND[r.kind], render: (r) => KIND[r.kind] },
    { key: "capacity", header: "Capacity", render: (r) => <span className="tabular-nums">{r.capacity || "—"}</span> },
    { key: "needs_approval", header: "Approval", searchValue: () => "", render: (r) => (r.needs_approval ? "Required" : "Automatic") },
    { key: "pending_bookings", header: "Pending", searchValue: () => "", render: (r) => <span className="tabular-nums">{r.pending_bookings}</span> },
    { key: "active", header: "Status", searchValue: () => "", render: (r) => <StatusBadge status={r.active ? "active" : "cancelled"} label={r.active ? "Open" : "Closed"} /> },
  ];
  if (query.isError) return <CampusOsError message="Rooms could not be loaded." retry={() => void query.refetch()} />;
  return (
    <Section title="Rooms, labs and halls" action={<PermissionGate permission="resources.bookings.manage"><Button size="sm" onClick={() => setEditing("new")}>Add room</Button></PermissionGate>}>
      <DataTable<Room> columns={columns} rows={query.data ?? []} loading={query.isLoading} rowKey={(r) => r.id} onRowClick={setEditing} searchKeys={["name"]} searchPlaceholder="Search rooms…" emptyTitle="No rooms yet" emptyDescription="Add a lab, classroom or hall so faculty can book it." />
      <RoomModal institutionId={institutionId} room={editing === "new" ? null : editing} open={editing !== null} onClose={() => setEditing(null)} />
    </Section>
  );
}
