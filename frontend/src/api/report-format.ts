/** The file types a Campus report can be downloaded as. The server decides who may download. */
export type ReportFormat = "csv" | "xlsx" | "pdf";

export const REPORT_FORMATS: { value: ReportFormat; label: string }[] = [
  { value: "csv", label: "CSV" },
  { value: "xlsx", label: "Excel" },
  { value: "pdf", label: "PDF" },
];

/** Query parameter for the server: CSV is its default, so it is left out. */
export const formatParam = (format: ReportFormat) => (format === "csv" ? {} : { format });
