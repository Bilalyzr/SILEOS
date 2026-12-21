import { useQuery } from "@tanstack/react-query";
import { campusOps } from "@/api/campus-admin-ops";
import { Field, NativeSelect } from "../shared/kit";

export type AudienceMode = "all" | "roles" | "batches";
export const ROLE_OPTIONS = [{ value: "student", label: "Students" }, { value: "teacher", label: "Teachers" }, { value: "finance", label: "Finance" }, { value: "warden", label: "Wardens" }, { value: "transport", label: "Transport" }, { value: "manager", label: "Managers" }];

const toggle = (list: readonly string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/** All Campus, Specific Roles or Specific Batches. */
export function AudiencePicker({ institutionId, mode, onMode, roles, onRoles, batches, onBatches }: {
  institutionId: number; mode: AudienceMode; onMode: (m: AudienceMode) => void; roles: string[]; onRoles: (r: string[]) => void; batches: string[]; onBatches: (b: string[]) => void;
}) {
  const list = useQuery({ queryKey: ["desk-batches", institutionId], queryFn: () => campusOps.batches(institutionId), enabled: mode === "batches" });
  const chips = mode === "roles" ? ROLE_OPTIONS : (list.data ?? []).map((b) => ({ value: String(b.id), label: b.name }));
  const picked = mode === "roles" ? roles : batches;
  const change = mode === "roles" ? onRoles : onBatches;
  return (
    <div className="space-y-2">
      <Field label="Target audience"><NativeSelect value={mode} onChange={(v) => onMode(v as AudienceMode)} options={[{ value: "all", label: "All Campus" }, { value: "roles", label: "Specific Roles" }, { value: "batches", label: "Specific Batches" }]} /></Field>
      {mode !== "all" ? (
        <div className="flex flex-wrap gap-2" role="group" aria-label={mode === "roles" ? "Roles" : "Batches"}>
          {chips.map((c) => (
            <button key={c.value} type="button" aria-pressed={picked.includes(c.value)} onClick={() => change(toggle(picked, c.value))}
              className={`rounded-full border px-3 py-1 text-sm ${picked.includes(c.value) ? "border-copper-500 bg-copper-500 text-white" : "border-ink-900/15 bg-white text-ink-700"}`}>{c.label}</button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
