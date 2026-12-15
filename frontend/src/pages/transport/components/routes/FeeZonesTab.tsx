/** Fee Zones & Slabs (T2): distance bands with monthly transport fees,
 * synced to Finance via the fee-plan link. Management edits; finance reads. */
import { useState } from "react";
import { toast } from "react-hot-toast";
import { Plus } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import type { FeeZone } from "@/services/transportService";

export function FeeZonesTab({
  zones,
  loading,
  onCreate,
  onUpdate,
}: {
  zones: FeeZone[];
  loading: boolean;
  onCreate: (name: string, monthlyFee: number) => Promise<void>;
  onUpdate: (zoneId: number, patch: { name?: string; monthly_fee?: number }) => Promise<void>;
}) {
  const [editor, setEditor] = useState<FeeZone | "new" | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<FeeZone | null>(null);
  const [name, setName] = useState("");
  const [fee, setFee] = useState("");
  const [pending, setPending] = useState(false);

  const openEditor = (zone: FeeZone | "new") => {
    setEditor(zone);
    setName(zone === "new" ? "" : zone.name);
    setFee(zone === "new" ? "" : String(zone.monthly_fee));
  };

  const save = async () => {
    const monthly = Number(fee);
    if (!name.trim() || Number.isNaN(monthly) || monthly < 0) {
      toast.error("A name and a non-negative fee are required");
      return;
    }
    setPending(true);
    try {
      if (editor === "new") {
        await onCreate(name.trim(), monthly);
        toast.success("Fee zone created");
      } else if (editor) {
        await onUpdate(editor.id, { name: name.trim(), monthly_fee: monthly });
        toast.success("Fee zone updated");
      }
      setEditor(null);
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Could not save");
    } finally {
      setPending(false);
    }
  };

  const columns: DataTableColumn<FeeZone>[] = [
    { key: "name", header: "Zone / slab" },
    {
      key: "monthly_fee",
      header: "Monthly fee",
      render: (z) => (
        <span className="tabular-nums">
          ₹{z.monthly_fee.toLocaleString("en-IN")} <span className="text-xs text-ink-500">/ month · {z.currency}</span>
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      render: (z) => (
        <PermissionGate permission="transport.routes.edit">
          <Button variant="outline" size="sm" onClick={() => openEditor(z)}>
            Edit
          </Button>
        </PermissionGate>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-ink-600">
          Distance bands and their monthly transport fee. Stops reference a zone; Finance reads the same slabs.
        </p>
        <PermissionGate permission="transport.routes.edit">
          <Button size="sm" onClick={() => openEditor("new")}>
            <Plus size={14} /> Add zone
          </Button>
        </PermissionGate>
      </div>
      <DataTable<FeeZone>
        rows={zones}
        loading={loading}
        rowKey={(z) => z.id}
        searchKeys={["name"]}
        searchPlaceholder="Search zone…"
        exportCsv={{ filename: "transport-fee-zones" }}
        emptyTitle="No fee zones"
        emptyDescription="Add the first distance band to price stops."
        columns={columns}
      />

      <DetailDrawer
        open={editor !== null}
        title={editor === "new" ? "Add fee zone" : "Edit fee zone"}
        onClose={() => setEditor(null)}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setEditor(null)}>
              Cancel
            </Button>
            <Button size="sm" disabled={pending} onClick={() => void save()}>
              {pending ? "Saving…" : "Save zone"}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <label className="block text-xs text-ink-600">
            <span className="mb-1 block">Zone name</span>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="0–5 km" />
          </label>
          <label className="block text-xs text-ink-600">
            <span className="mb-1 block">Monthly fee (₹)</span>
            <Input type="number" value={fee} onChange={(e) => setFee(e.target.value)} placeholder="1200" />
          </label>
        </div>
      </DetailDrawer>

      <ConfirmModal
        open={confirmRemove !== null}
        title="Remove fee zone"
        message={`Zone "${confirmRemove?.name}" will no longer be offered to new stops.`}
        confirmLabel="Remove"
        danger
        pending={pending}
        onConfirm={() => {
          setConfirmRemove(null);
        }}
        onCancel={() => setConfirmRemove(null)}
      />
    </div>
  );
}
