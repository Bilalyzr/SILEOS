import type { MessFeedback } from "@/api/campus-hostel";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { formatDate } from "@/components/institutions/CampusOsPrimitives";
import { useFeedback } from "../hostel-queries";
import { MEALS, MEAL_LABEL, average } from "../mess-helpers";

const columns: DataTableColumn<MessFeedback>[] = [
  { key: "meal_date", header: "Date", render: (r) => formatDate(r.meal_date), searchValue: (r) => r.meal_date },
  { key: "meal", header: "Meal", render: (r) => MEAL_LABEL[r.meal], searchValue: (r) => MEAL_LABEL[r.meal] },
  { key: "student_name", header: "Resident", render: (r) => r.student_name ?? "—" },
  { key: "rating", header: "Rating", render: (r) => <span aria-label={`${r.rating} out of 5`} className="tabular-nums">{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span>, searchValue: (r) => String(r.rating) },
  { key: "comment", header: "Comment", render: (r) => r.comment || "—" },
];

/** Meal ratings from residents: the average per meal, then the log. */
export function FeedbackLog({ iid }: { iid: number }) {
  const feedback = useFeedback(iid);
  const rows = feedback.data ?? [];
  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Average rating by meal">
        {MEALS.map((meal) => {
          const avg = average(rows.filter((r) => r.meal === meal).map((r) => r.rating));
          return (
            <div key={meal} className="rounded-lg border border-ink-900/10 bg-white px-3 py-2">
              <dt className="text-[11px] uppercase tracking-wide text-ink-500">{MEAL_LABEL[meal]}</dt>
              <dd className="text-xl font-semibold tabular-nums">{avg === null ? "—" : avg.toFixed(1)}</dd>
            </div>
          );
        })}
      </dl>
      <DataTable<MessFeedback> columns={columns} rows={rows} rowKey={(r) => r.id} loading={feedback.isLoading} searchKeys={["student_name", "meal", "comment"]} searchPlaceholder="Search feedback…" exportCsv={{ filename: "hostel-meal-feedback" }} emptyTitle="No meal ratings yet" pageSize={10} />
    </div>
  );
}
