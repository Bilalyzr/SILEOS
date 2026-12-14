/** Shown to a student who has no bed. There is no hostel application in the system yet, so this says who to ask. */
export function DayScholarCard() {
  return (
    <section className="rounded-xl border border-dashed border-ink-900/20 bg-limestone-50 p-6 text-center" aria-label="Day scholar">
      <h2 className="text-base font-semibold text-ink-900">You are a day scholar</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-ink-700">You have not been given a hostel bed, so room, pass and mess details are not shown. To apply for a hostel bed, ask the hostel office or your campus admin. They allocate beds and will appear here once you have one.</p>
    </section>
  );
}
