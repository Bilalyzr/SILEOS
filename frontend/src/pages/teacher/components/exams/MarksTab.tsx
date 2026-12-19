/** Tab 1 — Marks Entry Grid: exam cycle + course/batch selectors, then the editable sheet. */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CampusOsEmpty, CampusOsError, CampusOsLoading, errorMessage } from "@/components/institutions/CampusOsPrimitives";
import { fetchSheet, keys } from "./exams-api";
import type { ExamPaper } from "./exams-types";
import { Field, SelectBox } from "../courses/Fields";
import { SheetEditor } from "./SheetEditor";

export function MarksTab({ iid, papers }: { iid: number; papers: readonly ExamPaper[] }) {
  const [exam, setExam] = useState("");
  const [paperId, setPaperId] = useState("");
  const exams = [...new Set(papers.map((p) => p.exam_name))];
  const options = papers.filter((p) => p.exam_name === exam);
  const id = Number(paperId);
  const sheet = useQuery({ queryKey: keys.sheet(iid, id), queryFn: () => fetchSheet(iid, id), enabled: id > 0, refetchOnWindowFocus: false });

  if (!papers.length) return <CampusOsEmpty title="No exam papers assigned" description="Papers for your batches appear here once the exam cell schedules them." />;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Exam cycle">
          <SelectBox value={exam} placeholder="Select an exam" options={exams.map((e) => ({ value: e, label: e }))} onChange={(e) => { setExam(e.target.value); setPaperId(""); }} />
        </Field>
        <Field label="Course / Batch">
          <SelectBox value={paperId} placeholder="Select a course and batch" disabled={!exam} onChange={(e) => setPaperId(e.target.value)}
            options={options.map((p) => ({ value: p.paper_id, label: `${p.subject} · ${p.batch_name}` }))} />
        </Field>
      </div>
      {!id ? <CampusOsEmpty title="Choose a paper" description="Pick an exam cycle and a course/batch to open its marks sheet." /> : null}
      {id && sheet.isLoading ? <CampusOsLoading label="Loading marks sheet" /> : null}
      {id && sheet.isError ? <CampusOsError message={errorMessage(sheet.error, "The marks sheet could not be loaded.")} retry={() => void sheet.refetch()} /> : null}
      {id && sheet.data ? <SheetEditor key={sheet.data.paper.paper_id} iid={iid} sheet={sheet.data} /> : null}
    </div>
  );
}
