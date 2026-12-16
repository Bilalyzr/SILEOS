/** Instant student search (F2 Tab 1): Roll/Admission No, Name, Phone or Email →
 * debounced financeService.searchStudents, compact result dropdown. */
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { financeService, type StudentSearchRow } from "@/services/financeService";

export function StudentSearchBar({
  iid,
  onSelect,
}: {
  iid: number;
  onSelect: (student: StudentSearchRow) => void;
}) {
  const [term, setTerm] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(term.trim()), 250);
    return () => clearTimeout(t);
  }, [term]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const query = useQuery({
    queryKey: ["finance-student-search", iid, debounced],
    queryFn: () => financeService.searchStudents(iid, debounced),
    enabled: debounced.length >= 2,
  });

  const results = query.data ?? [];

  return (
    <div ref={boxRef} className="relative">
      <div className="flex items-center gap-2 rounded-xl px-3 py-2" style={{ border: "1px solid #e4e7ec" }}>
        <Search size={16} className="shrink-0 text-ink-400" />
        <input
          className="w-full bg-transparent text-sm outline-none"
          placeholder="Search by Admission No, Name, Phone or Email…"
          value={term}
          aria-label="Search student"
          onChange={(e) => {
            setTerm(e.target.value);
            setOpen(true);
          }}
        />
        {query.isFetching ? <span className="text-xs text-ink-400">…</span> : null}
      </div>
      {open && debounced.length >= 2 ? (
        <div
          className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-xl bg-white p-1 shadow-lg"
          style={{ border: "1px solid #e4e7ec" }}
          role="listbox"
        >
          {results.length === 0 && !query.isFetching ? (
            <p className="px-3 py-2 text-sm text-ink-500">No students matched.</p>
          ) : null}
          {results.map((s) => (
            <button
              key={s.member_id}
              type="button"
              role="option"
              aria-selected={false}
              className="block w-full rounded-lg px-3 py-2 text-left hover:bg-limestone-100"
              onClick={() => {
                onSelect(s);
                setOpen(false);
                setTerm("");
              }}
            >
              <span className="block text-sm font-medium text-ink-strong">{s.full_name}</span>
              <span className="block text-xs text-ink-500">
                {[s.admission_number && `Adm ${s.admission_number}`, s.phone, s.email].filter(Boolean).join(" · ")}
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
