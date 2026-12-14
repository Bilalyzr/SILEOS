/** /hostel/buildings-rooms: blocks, floors, rooms and beds. */
import { useMemo, useState } from "react";
import { usePermission } from "@/auth/rbac/usePermission";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { Button } from "@/components/ui/button";
import { CampusOsEmpty, CampusOsError, CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import { WorkspaceFrame, useWorkspace, type WorkspaceContext } from "@/pages/campus/workspace-helpers";
import type { CampusRoleKey } from "@/config/roles";
import type { HostelRoom } from "@/api/campus-hostel";
import { useBlocks, useOccupancy, useRefreshHostel } from "./hostel-queries";
import { BlockFormModal } from "./components/BlockFormModal";
import { BlockTabs } from "./components/BlockTabs";
import { CapacitySummary } from "./components/CapacitySummary";
import { FloorMatrix } from "./components/FloorMatrix";
import { RoomDrawer } from "./components/RoomDrawer";
import { RoomFormModal } from "./components/RoomFormModal";
import { RoomsTable } from "./components/RoomsTable";

type View = "matrix" | "table";

function Page({ ws, role }: { ws: WorkspaceContext; role: CampusRoleKey }) {
  const iid = ws.institutionId;
  const blocks = useBlocks(iid);
  const occupancy = useOccupancy(iid);
  const refresh = useRefreshHostel(iid);
  const [blockId, setBlockId] = useState<number | null>(null);
  const [view, setView] = useState<View>("matrix");
  const [openRoomId, setOpenRoomId] = useState<number | null>(null);
  const [addingBlock, setAddingBlock] = useState(false);
  const [roomForm, setRoomForm] = useState<{ room: HostelRoom | null } | null>(null);

  const list = blocks.data ?? [];
  const block = list.find((b) => b.id === blockId) ?? list[0] ?? null;
  const openRoom = block?.rooms.find((r) => r.id === openRoomId) ?? null; // re-read from fresh data after every change
  const occupants = useMemo(() => Object.fromEntries((occupancy.data?.allocations ?? []).map((a) => [a.member_id, a.student_name ?? "Resident"])), [occupancy.data]);

  const actions = (
    <>
      <PermissionGate permission="hostel.blocks.manage">
        <Button size="sm" variant="outline" onClick={() => setAddingBlock(true)}>Add block</Button>
        {block && <Button size="sm" onClick={() => setRoomForm({ room: null })}>Add room</Button>}
      </PermissionGate>
    </>
  );

  return (
    <WorkspaceFrame role={role} ws={ws} loading={false} permission="hostel.blocks.view" title="Buildings & rooms" subtitle="Blocks, floors, rooms and every bed, with who is in it." actions={actions}>
      {blocks.isLoading && <CampusOsLoading label="Loading blocks" />}
      {blocks.isError && <CampusOsError message="Blocks could not be loaded." retry={() => void blocks.refetch()} />}
      {!blocks.isLoading && !blocks.isError && !block && <CampusOsEmpty title="No hostel blocks yet" description="Add a block, then its rooms, to start allocating beds." />}
      {block && (
        <div className="space-y-4">
          <BlockTabs blocks={list} activeId={block.id} onSelect={(id) => setBlockId(id)} />
          <CapacitySummary block={block} />
          <div role="group" aria-label="View" className="flex gap-2">
            {(["matrix", "table"] as const).map((v) => (
              <Button key={v} size="sm" variant={view === v ? "default" : "outline"} aria-pressed={view === v} onClick={() => setView(v)}>
                {v === "matrix" ? "Floor matrix" : "Table"}
              </Button>
            ))}
          </div>
          {view === "matrix" ? <FloorMatrix block={block} onOpen={(r) => setOpenRoomId(r.id)} /> : <RoomsTable block={block} onOpen={(r) => setOpenRoomId(r.id)} />}
          <RoomDrawer iid={iid} block={block} room={openRoom} occupants={occupants} onClose={() => setOpenRoomId(null)} onEdit={(room) => setRoomForm({ room })} onChanged={refresh} />
          {roomForm && <RoomFormModal iid={iid} block={block} room={roomForm.room} open onClose={() => setRoomForm(null)} onSaved={() => { setRoomForm(null); refresh(); }} />}
        </div>
      )}
      {addingBlock && <BlockFormModal iid={iid} open onClose={() => setAddingBlock(false)} onCreated={(id) => { setAddingBlock(false); setBlockId(id); refresh(); }} />}
    </WorkspaceFrame>
  );
}

export function HostelBuildingsRooms() {
  const { role } = usePermission();
  const { ws, loading } = useWorkspace();
  if (!ws || loading) {
    return <WorkspaceFrame role={role} ws={ws} loading permission="hostel.blocks.view" title="Buildings & rooms">{null}</WorkspaceFrame>;
  }
  return <Page ws={ws} role={role} />;
}
