import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type MessMenuDay } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { DetailDrawer } from "@/components/shared/DetailDrawer";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { DAY_LABEL, MEALS, MEAL_LABEL } from "../mess-helpers";

/** Edit one day's four meals. Only this day is sent; the rest of the week is untouched. */
export function MenuDayDrawer({ iid, day, onClose, onSaved }: { iid: number; day: MessMenuDay | null; onClose: () => void; onSaved: () => void }) {
  const [draft, setDraft] = useState<MessMenuDay | null>(day);
  const [error, setError] = useState("");
  useEffect(() => { setDraft(day); setError(""); }, [day]);
  const save = useMutation({
    mutationFn: () => hostelApi.saveMenu(iid, [draft!]),
    onSuccess: () => { toast.success(`${DAY_LABEL[draft!.day_of_week]} menu saved`); onSaved(); },
    onError: (cause) => setError(errorMessage(cause, "The menu could not be saved.")),
  });
  return (
    <DetailDrawer
      open={!!day}
      onClose={onClose}
      title={day ? `${DAY_LABEL[day.day_of_week]} menu` : ""}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Saving…" : "Save day"}</Button></>}
    >
      {draft && (
        <div className="space-y-3">
          {error && <p role="alert" className="campus-error">{error}</p>}
          {MEALS.map((meal) => (
            <label key={meal} className="campus-form">{MEAL_LABEL[meal]}
              <textarea className="campus-select" rows={2} maxLength={300} value={draft[meal]} onChange={(e) => setDraft({ ...draft, [meal]: e.target.value })} />
            </label>
          ))}
        </div>
      )}
    </DetailDrawer>
  );
}
