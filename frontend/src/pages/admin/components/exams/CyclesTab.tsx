import * as React from "react";
import { PermissionGate } from "@/auth/rbac/PermissionGate";
import { Button } from "@/components/ui/button";
import { Section } from "../shared/kit";
import { CycleModal } from "./CycleModal";
import { PaperModal } from "./PaperModal";
import { ScheduleTable } from "./ScheduleTable";
import { StatusStepper } from "./StatusStepper";
import { CycleSelect, useCycles } from "./useCycles";

export function CyclesTab({ institutionId }: { institutionId: number }) {
  const { cycles, current, setPicked } = useCycles(institutionId);
  const [creating, setCreating] = React.useState(false);
  const [adding, setAdding] = React.useState(false);
  const published = current?.status === "PUBLISHED";
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <CycleSelect cycles={cycles} current={current} onPick={setPicked} />
        <PermissionGate permission="exams.schedule.manage"><Button className="ml-auto" onClick={() => setCreating(true)}>Create Exam Cycle</Button></PermissionGate>
      </div>
      {current ? (
        <>
          <StatusStepper institutionId={institutionId} cycle={current} />
          <Section title={`Schedule · ${current.name}`} action={published ? null : <PermissionGate permission="exams.schedule.manage"><Button size="sm" onClick={() => setAdding(true)}>Add exam</Button></PermissionGate>}>
            <ScheduleTable institutionId={institutionId} cycleId={current.id} locked={published} />
          </Section>
          <PaperModal institutionId={institutionId} cycleId={current.id} open={adding} onClose={() => setAdding(false)} />
        </>
      ) : <p className="rounded-lg border border-dashed border-ink-900/20 p-6 text-sm text-ink-500">No exam cycle yet. Create one to start scheduling.</p>}
      <CycleModal institutionId={institutionId} open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}
