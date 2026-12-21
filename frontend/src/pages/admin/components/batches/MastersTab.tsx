import { DepartmentsPanel } from "./DepartmentsPanel";
import { ProgramsPanel } from "./ProgramsPanel";
import { YearsPanel } from "./YearsPanel";

export function MastersTab({ institutionId }: { institutionId: number }) {
  return (
    <div className="space-y-8">
      <YearsPanel institutionId={institutionId} />
      <DepartmentsPanel institutionId={institutionId} />
      <ProgramsPanel institutionId={institutionId} />
    </div>
  );
}
