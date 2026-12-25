/** The institution as SILEOS set it up, read only. */
import { useQuery } from "@tanstack/react-query";
import { governanceApi } from "@/api/governance";
import { card, words } from "@/pages/superadmin/subscription/format";

export function CampusProfileCard() {
  const query = useQuery({ queryKey: ["gov", "campus-profile"], queryFn: () => governanceApi.campusProfile() });
  const p = query.data;
  if (query.isError) return <p role="alert" className="text-sm text-red-600">The institution profile could not be loaded.</p>;
  if (!p) return null;
  const rows: [string, string][] = [
    ["Type", words(p.type)], ["Academic year", p.academicYear], ["Timezone", p.timezone],
    ["Terms", p.termStructure ? words(p.termStructure) : ""], ["Minimum attendance", p.minAttendancePct == null ? "" : `${p.minAttendancePct}%`],
    ["Currency", p.currency], ["Date format", p.dateFormat], ["Working days", p.workingDays.map(words).join(", ")],
    ["Grading scale", p.gradingScale.map((g) => `${g.grade} ${g.minPct}–${g.maxPct}`).join(" · ")],
    ...p.customAttributes.map((a): [string, string] => [a.label, String(a.value)]),
  ];
  return (
    <section className={card} aria-label="Institution">
      <div className="mb-3 flex items-center gap-3">
        {p.logoUrl ? <img src={p.logoUrl} alt={`${p.name} logo`} className="h-12 w-12 rounded-lg object-contain" /> : null}
        <h2 className="font-semibold">{p.name}</h2>
        {p.accentColor ? <span aria-label="Accent colour" className="h-4 w-4 rounded-full" style={{ backgroundColor: p.accentColor }} /> : null}
      </div>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        {rows.filter(([, v]) => v).map(([label, value]) => <div key={label}><dt className="text-xs text-ink-500">{label}</dt><dd className="break-words">{value}</dd></div>)}
      </dl>
    </section>
  );
}
