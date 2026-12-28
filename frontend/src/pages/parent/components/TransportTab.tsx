/** Commute safety: live delay alerts, route card and requests. Own-commute children get a short note. */
import { parentService } from "@/api/parent";
import type { ParentChild } from "@/types/parent";
import { day, Loaded, Note, useChildQuery } from "./parts";
import { RideRequests } from "./RideRequests";
import { RouteCard } from "./RouteCard";

function Bus({ child }: { child: ParentChild }) {
  const query = useChildQuery(child, "transport", parentService.transport, 60_000); // keeps the delay banner current
  return (
    <Loaded query={query}>
      {(data) =>
        !data.assigned ? (
          <Note><strong>Own Commute.</strong> {child.name} is not allotted to a campus bus.</Note>
        ) : (
          <div className="space-y-4">
            {data.incidents.map((i) => (
              <p key={i.id} role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                <strong className="capitalize">{i.type.replace(/_/g, " ").toLowerCase()}</strong> on your child's route · reported {i.created_at ? day(i.created_at, "d MMM, h:mm a") : "today"}
              </p>
            ))}
            <RouteCard child={child} data={data} />
            <RideRequests child={child} />
          </div>
        )
      }
    </Loaded>
  );
}

export function TransportTab({ child }: { child: ParentChild }) {
  if (!child.modules.transport) return <Note><strong>Own Commute.</strong> {child.institution_name} has not switched transport on.</Note>;
  return <Bus child={child} />;
}
