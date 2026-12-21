import { RoomsPanel } from "./RoomsPanel";
import { BookingsPanel } from "./BookingsPanel";

export function FacilitiesTab({ institutionId }: { institutionId: number }) {
  return (
    <div className="space-y-8">
      <BookingsPanel institutionId={institutionId} />
      <RoomsPanel institutionId={institutionId} />
    </div>
  );
}
