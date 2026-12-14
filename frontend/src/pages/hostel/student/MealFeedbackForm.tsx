import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { hostelApi, type Meal } from "@/api/campus-hostel";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { MEALS, MEAL_LABEL } from "../mess-helpers";

/** Rate a meal from the last week, one to five stars, with an optional note. Rating again replaces the earlier rating. */
export function MealFeedbackForm({ iid }: { iid: number }) {
  const [meal, setMeal] = useState<Meal>("dinner");
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const send = useMutation({
    mutationFn: () => hostelApi.giveFeedback(iid, { meal, rating, comment: comment.trim() }),
    onSuccess: () => { toast.success("Thanks for the feedback"); setRating(0); setComment(""); setError(""); },
    onError: (cause) => setError(errorMessage(cause, "The feedback could not be sent.")),
  });
  return (
    <section className="space-y-3 rounded-xl border border-ink-900/10 bg-white p-4" aria-label="Meal feedback">
      <h3 className="text-sm font-semibold text-ink-900">Rate today&apos;s meal</h3>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (rating) send.mutate(); }}>
        {error && <p role="alert" className="campus-error">{error}</p>}
        <label className="campus-form">Meal
          <select className="campus-select" value={meal} onChange={(e) => setMeal(e.target.value as Meal)}>{MEALS.map((m) => <option key={m} value={m}>{MEAL_LABEL[m]}</option>)}</select>
        </label>
        <div role="radiogroup" aria-label="Rating" className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setRating(n)} className={`h-9 w-9 rounded-lg border text-lg ${n <= rating ? "border-amber-400 bg-amber-100 text-amber-700" : "border-ink-900/15 text-ink-500"}`}>★</button>
          ))}
        </div>
        <label className="campus-form">Comment (optional)<input className="campus-select" maxLength={300} value={comment} onChange={(e) => setComment(e.target.value)} /></label>
        <Button type="submit" disabled={!rating || send.isPending}>{send.isPending ? "Sending…" : "Send feedback"}</Button>
      </form>
    </section>
  );
}
