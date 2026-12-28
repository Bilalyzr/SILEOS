/** Hostel safety: consent queue, outing status, roll call, room and mess. Day scholars get a short note. */
import { parentService } from "@/api/parent";
import type { ParentChild } from "@/types/parent";
import { Loaded, Note, useChildQuery } from "./parts";
import { ConsentQueue } from "./ConsentQueue";
import { OutingStatus } from "./OutingStatus";
import { RoomCard } from "./RoomCard";

function Hostel({ child }: { child: ParentChild }) {
  const query = useChildQuery(child, "hostel", parentService.hostel);
  return (
    <Loaded query={query}>
      {(data) => (
        <div className="space-y-4">
          <ConsentQueue child={child} passes={data.passes} allowed={data.can_approve_gate_pass} />
          {data.resident ? (
            <>
              <OutingStatus data={data} />
              <RoomCard data={data} />
            </>
          ) : (
            <Note><strong>Day Scholar.</strong> {child.name} does not have a hostel room.</Note>
          )}
        </div>
      )}
    </Loaded>
  );
}

export function HostelTab({ child }: { child: ParentChild }) {
  if (!child.modules.hostel) return <Note><strong>Day Scholar.</strong> {child.institution_name} has not switched hostel on.</Note>;
  return <Hostel child={child} />;
}
