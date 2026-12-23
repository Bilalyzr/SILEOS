/** Academic years and terms: lock completed ones, and start the next year. */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { governanceApi } from "@/api/governance";
import { ConfirmModal } from "@/components/shared/ConfirmModal";
import { Button } from "@/components/ui/button";
import type { AcademicPeriod } from "@/types/governance";
import { errorText } from "../people-access/shared";
import { PeriodTable } from "./PeriodTable";
import { RolloverWizard } from "./RolloverWizard";

type Asked = { kind: "year" | "term"; period: AcademicPeriod };

export function AcademicYearsTab({ institutionId: id }: { institutionId: number }) {
  const client = useQueryClient();
  const periods = useQuery({ queryKey: ["gov", "periods", id], queryFn: () => governanceApi.academicPeriods(id) });
  const [asked, setAsked] = React.useState<Asked | null>(null);
  const [wizard, setWizard] = React.useState(false);
  const refresh = () => void client.invalidateQueries({ queryKey: ["gov", "periods", id] });

  const apply = async () => {
    if (!asked) return;
    try {
      await governanceApi.setPeriodLock(asked.kind, asked.period.id, !asked.period.locked, id);
      refresh();
      toast.success(`${asked.period.name} ${asked.period.locked ? "unlocked" : "locked"}`);
    } catch (error) {
      toast.error(errorText(error, "The lock could not be changed."));
    } finally {
      setAsked(null);
    }
  };

  if (periods.isError) return <p role="alert" className="text-sm text-red-600">{errorText(periods.error, "Academic years could not be loaded.")}</p>;
  if (!periods.data) return <p className="text-sm text-ink-500">Loading years…</p>;

  return (
    <div className="space-y-4">
      <div className="flex justify-end"><Button type="button" onClick={() => setWizard(true)}>Start new academic year</Button></div>
      <PeriodTable title="Academic years" rows={periods.data.years} onToggle={(period) => setAsked({ kind: "year", period })} />
      <PeriodTable title="Terms" rows={periods.data.terms} onToggle={(period) => setAsked({ kind: "term", period })} />
      <p className="text-xs text-ink-500">A locked term blocks changes to the term and to its exams, marks and attendance. A locked year blocks edits to the year itself.</p>
      <ConfirmModal open={!!asked} title={`${asked?.period.locked ? "Unlock" : "Lock"} ${asked?.period.name ?? ""}`}
        message={asked?.period.locked ? "Edits become possible again." : "Edits will be refused until you unlock it."}
        confirmLabel={asked?.period.locked ? "Unlock" : "Lock"} onConfirm={() => void apply()} onCancel={() => setAsked(null)} />
      <RolloverWizard open={wizard} institutionId={id} onClose={() => setWizard(false)} onDone={refresh} />
    </div>
  );
}
