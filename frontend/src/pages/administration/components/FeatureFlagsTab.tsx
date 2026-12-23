/** Switch Campus OS modules on or off for one campus. Data is never deleted. */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { governanceApi } from "@/api/governance";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import type { ModuleKey } from "@/types/governance";
import { errorText } from "../people-access/shared";

export const MODULE_CARDS: { key: ModuleKey; label: string; effect: string }[] = [
  { key: "ADMISSIONS", label: "Admissions", effect: "Admissions menus and pages" },
  { key: "HOSTEL", label: "Hostel Management", effect: "Hostel menus and pages" },
  { key: "TRANSPORT", label: "Transport Fleet", effect: "Transport menus and pages" },
  { key: "ONLINE_PAYMENTS", label: "Finance Online Payments", effect: "Pay-online buttons; new online orders are refused" },
  { key: "LIBRARY", label: "Library", effect: "Library desk and issue/return" },
  { key: "EXAMS", label: "Exams & Hall Tickets", effect: "Exam menus and pages" },
  { key: "NOTICES", label: "Campus Notices", effect: "Notice tabs" },
];

export function FeatureFlagsTab({ institutionId: id }: { institutionId: number }) {
  const client = useQueryClient();
  const flags = useQuery({ queryKey: ["gov", "flags", id], queryFn: () => governanceApi.featureFlags(id) });
  const [turningOff, setTurningOff] = React.useState<(typeof MODULE_CARDS)[number] | null>(null);
  const [pending, setPending] = React.useState(false);

  const set = async (key: ModuleKey, label: string, enabled: boolean) => {
    setPending(true);
    try {
      await governanceApi.setFeatureFlag(key, enabled, id);
      await client.invalidateQueries({ queryKey: ["gov", "flags", id] });
      toast.success(`${label} ${enabled ? "enabled" : "switched off"}`);
    } catch (error) {
      toast.error(errorText(error, "The module could not be changed."));
    } finally {
      setPending(false);
      setTurningOff(null);
    }
  };

  if (flags.isError) return <p role="alert" className="text-sm text-red-600">{errorText(flags.error, "Modules could not be loaded.")}</p>;
  if (!flags.data) return <p className="text-sm text-ink-500">Loading modules…</p>;

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {MODULE_CARDS.map((card) => {
        const flag = flags.data.find((f) => f.moduleKey === card.key);
        const on = flag?.enabled ?? true;
        return (
          <div key={card.key} className="flex items-start justify-between gap-3 rounded-xl border border-ink-900/10 bg-white p-4">
            <div>
              <p className="font-semibold text-ink-900">{card.label}</p>
              <p className="text-xs text-ink-500">{card.effect}</p>
              {flag?.updatedBy ? <p className="mt-1 text-xs text-ink-400">Changed by {flag.updatedBy}</p> : null}
            </div>
            <button type="button" role="switch" aria-checked={on} aria-label={card.label} disabled={pending}
              onClick={() => (on ? setTurningOff(card) : void set(card.key, card.label, true))}
              className={`relative h-6 w-11 shrink-0 rounded-full ${on ? "bg-orange-500" : "bg-ink-900/20"}`}>
              <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
            </button>
          </div>
        );
      })}
      <ConfirmModal
        open={!!turningOff}
        title={`Switch off ${turningOff?.label ?? ""}`}
        message="Its links and pages are hidden from everyone on this campus except Super Admins until you switch it back on. No data is deleted."
        confirmLabel="Switch off"
        danger
        pending={pending}
        onConfirm={() => turningOff && void set(turningOff.key, turningOff.label, false)}
        onCancel={() => setTurningOff(null)}
      />
    </div>
  );
}
