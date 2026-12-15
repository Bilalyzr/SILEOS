/** Compliance & Expiry Vault (T2): every vehicle document across the fleet,
 * filterable by Valid / Expiring ≤30d / Expired, with a Renew Document modal
 * (records a new document row — renewals keep their history). */
import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "react-hot-toast";
import { RefreshCw } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { transportService, type DocType, type TransportVehicle, type VehicleDocument } from "@/services/transportService";
import { COMPLIANCE_TONE, COMPLIANCE_LABEL } from "../transport-helpers";

interface Row extends VehicleDocument {
  vehicle_id: number;
  reg_number: string;
}

const DOC_TYPES: DocType[] = ["INSURANCE", "FITNESS_FC", "PERMIT", "PUC", "ROAD_TAX"];

export function ComplianceVault({
  vehicles,
  iid,
  canManage,
}: {
  vehicles: TransportVehicle[];
  iid: number;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const [renew, setRenew] = useState<Row | null>(null);
  const [expires, setExpires] = useState("");
  const [policy, setPolicy] = useState("");
  const [pending, setPending] = useState(false);

  const rows = useMemo<Row[]>(
    () =>
      vehicles.flatMap((v) =>
        (v.documents ?? []).map((d) => ({ ...d, vehicle_id: v.id, reg_number: v.reg_number })),
      ),
    [vehicles],
  );

  const openRenew = (row: Row) => {
    setRenew(row);
    setExpires("");
    setPolicy(row.policy_number);
  };

  const renewDoc = async () => {
    if (!renew || !expires) {
      toast.error("Pick the new expiry date");
      return;
    }
    setPending(true);
    try {
      await transportService.addVehicleDocument(iid, renew.vehicle_id, {
        doc_type: renew.doc_type,
        policy_number: policy,
        expires_at: expires,
      });
      toast.success(`${renew.doc_type.replace("_", " ")} renewed for ${renew.reg_number}`);
      void qc.invalidateQueries({ queryKey: ["transport", "fleet-vehicles", iid] });
      setRenew(null);
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Could not renew");
    } finally {
      setPending(false);
    }
  };

  const columns: DataTableColumn<Row>[] = [
    { key: "reg_number", header: "Vehicle", render: (r) => r.reg_number },
    { key: "doc_type", header: "Document", render: (r) => r.doc_type.replace("_", " ") },
    { key: "policy_number", header: "Policy / ref", render: (r) => r.policy_number || "—" },
    { key: "expires_at", header: "Expires" },
    {
      key: "computed_status",
      header: "State",
      render: (r) => <StatusBadge status={COMPLIANCE_TONE[r.computed_status]} label={COMPLIANCE_LABEL[r.computed_status]} />,
    },
    {
      key: "actions",
      header: "",
      render: (r) =>
        canManage ? (
          <Button variant="outline" size="sm" onClick={() => openRenew(r)}>
            <RefreshCw size={13} /> Renew
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-2">
      <DataTable<Row>
        rows={rows}
        rowKey={(r) => r.id}
        searchKeys={["reg_number", "doc_type", "policy_number"]}
        searchPlaceholder="Search vehicle, document…"
        filters={[
          {
            key: "doc_type", label: "Document",
            options: DOC_TYPES.map((d) => ({ label: d.replace("_", " "), value: d })),
            predicate: (row, value) => row.doc_type === value,
          },
          {
            key: "state", label: "State",
            options: [
              { label: "Expired", value: "EXPIRED" },
              { label: "Expiring in 30 days", value: "EXPIRING_SOON" },
              { label: "Valid", value: "VALID" },
            ],
            predicate: (row, value) => row.computed_status === value,
          },
        ]}
        exportCsv={{ filename: "fleet-compliance" }}
        emptyTitle="No documents tracked"
        emptyDescription="Add insurance, FC, permit, PUC and road tax per vehicle."
        columns={columns}
      />

      {renew ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 p-4" role="dialog" aria-modal>
          <div className="w-full max-w-md rounded-2xl bg-white p-5" style={{ border: "1px solid #e4e7ec" }}>
            <h3 className="text-base font-semibold text-ink-strong">
              Renew {renew.doc_type.replace("_", " ")} — {renew.reg_number}
            </h3>
            <div className="mt-4 space-y-3">
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">New expiry date</span>
                <Input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Policy / reference</span>
                <Input value={policy} onChange={(e) => setPolicy(e.target.value)} />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setRenew(null)}>
                Cancel
              </Button>
              <Button size="sm" disabled={pending} onClick={() => void renewDoc()}>
                {pending ? "Renewing…" : "Record renewal"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
