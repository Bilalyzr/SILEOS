/** /batches/desk: batches with mentors and seat strength, plus the academic years, departments and programs behind them. */
import { DeskPage } from "./components/shared/DeskPage";
import { BatchesTab } from "./components/batches/BatchesTab";
import { MastersTab } from "./components/batches/MastersTab";

export default function BatchesDesk() {
  return (
    <DeskPage
      permission="batches.batches.view" title="Departments, Programs & Batches"
      subtitle="Who is in which batch, who mentors it, and the masters that organise it."
      tabs={[
        { key: "batches", label: "Batches & Mentors", render: (id) => <BatchesTab institutionId={id} /> },
        { key: "masters", label: "Departments & Programs Master", render: (id) => <MastersTab institutionId={id} /> },
      ]}
    />
  );
}
