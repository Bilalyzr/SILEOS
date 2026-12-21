/** /exams/desk: cycles and schedules, invigilation roster, marks moderation and result publication, re-evaluation finalization. */
import { DeskPage } from "./components/shared/DeskPage";
import { CyclesTab } from "./components/exams/CyclesTab";
import { RosterTab } from "./components/exams/RosterTab";
import { ModerationTab } from "./components/exams/ModerationTab";
import { ReevalTab } from "./components/exams/ReevalTab";

export default function ExamsDesk() {
  return (
    <DeskPage
      permission="exams.schedule.manage" title="Exam Controller"
      subtitle="Run each exam cycle from the first schedule to published results."
      tabs={[
        { key: "cycles", label: "Cycles & Schedules", render: (id) => <CyclesTab institutionId={id} /> },
        { key: "roster", label: "Invigilation Roster", render: (id) => <RosterTab institutionId={id} /> },
        { key: "moderation", label: "Moderation & Results", render: (id) => <ModerationTab institutionId={id} /> },
        { key: "reeval", label: "Re-evaluation", render: (id) => <ReevalTab institutionId={id} /> },
      ]}
    />
  );
}
