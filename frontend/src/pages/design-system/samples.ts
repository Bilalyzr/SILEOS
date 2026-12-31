/** Sample content for the document preview screen. */
import type { DocContent } from "@/lib/documents/types";

export const SAMPLE_ROWS = {
  columns: ["Item", "Reference", "Amount"],
  rows: [["Tuition fee", "T1-2026", "₹42,000"], ["Library fee", "LIB-07", "₹1,500"]],
};

export const SAMPLE_CONTENT: DocContent = {
  meta: [["Student", "Sample Student"], ["Academic year", "2026-27"]],
  tables: [SAMPLE_ROWS],
  callout: "Sample document. It carries no financial or academic value.",
};
