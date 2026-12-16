/** Scholarship & Concession Schemes (Tab 1): manage reusable schemes
 * (Merit, Financial Aid, Sibling Discount, Staff Ward, Sports Quota) with
 * % or flat cap and applicable fee heads. */
import { useState } from "react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { financeService, type ScholarshipScheme, type FeeHead } from "@/services/financeService";
import { formatInr } from "../finance-helpers";
import { StatusBadge } from "@/components/shared/StatusBadge";

export function SchemesTab({
  iid,
  schemes,
  onChanged,
}: {
  iid: number;
  schemes: ScholarshipScheme[];
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<"PERCENTAGE" | "FLAT">("FLAT");
  const [value, setValue] = useState("");
  const [heads, setHeads] = useState<number[]>([]);
  const [maxBeneficiaries, setMaxBeneficiaries] = useState("");
  const [pending, setPending] = useState(false);
  const [feeHeads, setFeeHeads] = useState<FeeHead[]>([]);

  const loadHeads = async () => {
    try {
      const heads = await financeService.heads(iid);
      setFeeHeads(heads);
    } catch {
      toast.error("Could not load fee heads");
    }
  };

  const submit = async () => {
    if (!name.trim() || !value) {
      toast.error("Name and value are required");
      return;
    }
    setPending(true);
    try {
      await financeService.scholarshipSchemeCreate(iid, {
        name,
        scheme_type: type,
        value: Number(value),
        applicable_fee_heads: heads,
        max_beneficiaries: maxBeneficiaries ? Number(maxBeneficiaries) : undefined,
      });
      toast.success("Scheme created");
      setOpen(false);
      setName("");
      setValue("");
      setHeads([]);
      setMaxBeneficiaries("");
      onChanged();
    } catch (e: unknown) {
      toast.error((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Creation failed");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-sm font-semibold text-ink-strong">Scholarship & Concession Schemes</h3>
        <Button size="sm" onClick={() => { loadHeads(); setOpen(true); }}>
          + Create Scheme
        </Button>
      </div>

      <DataTable<ScholarshipScheme>
        rows={schemes}
        loading={false}
        rowKey={(r) => r.id}
        searchKeys={["name"]}
        searchPlaceholder="Search scheme…"
        exportCsv={{ filename: `schemes-${iid}` }}
        emptyTitle="No schemes"
        emptyDescription="Create your first scholarship or concession scheme."
        columns={[
          { key: "name", header: "Scheme" },
          { key: "scheme_type", header: "Type" },
          { key: "value", header: "Value", render: (r) => r.scheme_type === "PERCENTAGE" ? `${r.value}%` : formatInr(r.value) },
          {
            key: "applicable_fee_heads", header: "Applicable Heads",
            render: (r) => r.applicable_fee_heads.length === 0 ? "All" : r.applicable_fee_heads.map((h) => `#${h}`).join(", "),
          },
          { key: "max_beneficiaries", header: "Max Beneficiaries", render: (r) => r.max_beneficiaries ?? "—" },
          { key: "created_at", header: "Created", render: (r) => r.created_at ? r.created_at.slice(0, 10) : "—" },
        ] as DataTableColumn<ScholarshipScheme>[]}
      />

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 p-4" role="dialog" aria-modal>
          <div className="w-full max-w-md rounded-2xl bg-white p-5" style={{ border: "1px solid #e4e7ec" }}>
            <h3 className="text-base font-semibold text-ink-strong">Create Scheme</h3>
            <div className="mt-4 space-y-3">
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Name</span>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Merit Scholarship / Sibling Discount" />
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Type</span>
                <select
                  value={type} onChange={(e) => setType(e.target.value as "PERCENTAGE" | "FLAT")}
                  className="w-full rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #e4e7ec" }}
                >
                  <option value="FLAT">Flat Amount (₹)</option>
                  <option value="PERCENTAGE">Percentage (%)</option>
                </select>
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Value</span>
                <Input
                  type="number"
                  min={0}
                  step={type === "PERCENTAGE" ? 0.1 : 1}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  placeholder={type === "PERCENTAGE" ? "e.g., 25" : "e.g., 5000"}
                />
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Applicable Fee Heads</span>
                <div className="flex flex-wrap gap-2">
                  {feeHeads.map((h) => (
                    <label key={h.id} className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={heads.includes(h.id)}
                        onChange={(e) => setHeads(e.target.checked ? [...heads, h.id] : heads.filter((id) => id !== h.id))}
                      />
                      {h.code} — {h.name}
                    </label>
                  ))}
                </div>
                <p className="text-xs text-ink-500">Leave empty to apply to all fee heads.</p>
              </label>
              <label className="block text-xs text-ink-600">
                <span className="mb-1 block">Max Beneficiaries (optional)</span>
                <Input
                  type="number"
                  min={1}
                  value={maxBeneficiaries}
                  onChange={(e) => setMaxBeneficiaries(e.target.value)}
                  placeholder="e.g., 50"
                />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
              <Button size="sm" disabled={pending} onClick={() => void submit()}>
                {pending ? "Creating…" : "Create Scheme"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}