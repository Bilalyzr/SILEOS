import { CampusOsPanel } from "@/components/institutions/CampusOsPrimitives";
import { FeedbackLog } from "./FeedbackLog";
import { RebatesPanel } from "./RebatesPanel";

/** Tab 4: rebate decisions, then the meal-rating log. */
export function RebatesTab({ iid }: { iid: number }) {
  return (
    <div className="space-y-6">
      <CampusOsPanel title="Mess rebate requests"><RebatesPanel iid={iid} /></CampusOsPanel>
      <CampusOsPanel title="Meal feedback"><FeedbackLog iid={iid} /></CampusOsPanel>
    </div>
  );
}
