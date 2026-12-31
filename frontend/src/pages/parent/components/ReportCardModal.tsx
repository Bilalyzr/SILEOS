/** Report card preview. A copy is placed on <body> so printing gives the card alone. */
import { useRef } from "react";
import { ExportButtons } from "@/lib/documents/ExportButtons";
import { createPortal } from "react-dom";
import { GlassDialog } from "@/components/ui/dialog";
import type { ParentChild, TermResult } from "@/types/parent";
import { SubjectMarks } from "./SubjectMarks";
import "./report-card.css";

function Card({ child, result }: { child: ParentChild; result: TermResult }) {
  return (
    <div className="space-y-3 text-sm text-slate-900">
      <h3 className="text-base font-bold">{child.institution_name} · Report card</h3>
      <p>{child.name} · Roll No {child.roll_no || "not assigned"} · {result.term_label}</p>
      <p className="tabular-nums">SGPA {result.sgpa} · CGPA {result.cgpa} · {result.result_status}</p>
      <SubjectMarks result={result} />
    </div>
  );
}

export function ReportCardModal({ child, result, open, onClose }: { child: ParentChild; result: TermResult; open: boolean; onClose: () => void }) {
  const printed = useRef<HTMLDivElement>(null);
  return (
    <>
      <GlassDialog open={open} onOpenChange={(o) => { if (!o) onClose(); }} title="Report card" size="lg">
        <div ref={printed}><Card child={child} result={result} /></div>
        <div className="mt-4 flex justify-end">
          <ExportButtons contentRef={printed} docCode="EXM" documentTitle={`Report Card - ${result.term_label}`} />
        </div>
      </GlassDialog>
      {open && createPortal(<div className="parent-report-print"><Card child={child} result={result} /></div>, document.body)}
    </>
  );
}
