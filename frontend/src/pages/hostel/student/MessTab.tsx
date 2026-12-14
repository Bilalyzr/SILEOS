import { useQuery } from "@tanstack/react-query";
import { hostelApi } from "@/api/campus-hostel";
import { CampusOsError, CampusOsLoading } from "@/components/institutions/CampusOsPrimitives";
import { DIET_LABEL } from "../mess-helpers";
import { MealFeedbackForm } from "./MealFeedbackForm";
import { MessMenuCard } from "./MessMenuCard";
import { RebateForm } from "./RebateForm";

export function MessTab({ iid }: { iid: number }) {
  const q = useQuery({ queryKey: ["hostel", "my-mess", iid], queryFn: () => hostelApi.messMe(iid) });
  if (q.isLoading) return <CampusOsLoading label="Loading the mess" />;
  if (q.isError || !q.data) return <CampusOsError message="The mess details could not be loaded." retry={() => void q.refetch()} />;
  const { plan, menu, rebates } = q.data;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-ink-900">Mess menu</h2>
        {plan && <p className="text-sm text-ink-700">Your plan: <span className="font-medium">{DIET_LABEL[plan.diet_type]}</span>{plan.active ? "" : " (paused)"}</p>}
      </div>
      <MessMenuCard menu={menu} />
      <div className="grid gap-4 lg:grid-cols-2">
        <RebateForm iid={iid} rebates={rebates} onSent={() => void q.refetch()} />
        <MealFeedbackForm iid={iid} />
      </div>
    </div>
  );
}
