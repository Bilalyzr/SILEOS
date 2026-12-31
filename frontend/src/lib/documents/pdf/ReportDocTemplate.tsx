/** Marksheets, attendance, finance and hostel reports, transcripts and syllabi. */
import type { DocTable } from "../types";
import { DocDataTable, DocKpiStrip, DocSignatureBlock } from "./SileosDocBlocks";
import { SileosDocShell, type ShellProps } from "./SileosDocShell";

interface Props extends Omit<ShellProps, "children" | "docType"> {
  title: string;
  period?: string;
  kpis?: [string, string][];
  tables: (DocTable & { heading?: string })[];
}

export const ReportDocTemplate = ({ title, period, kpis = [], tables, ...shell }: Props) => (
  <SileosDocShell {...shell} docType="Report">
    <h1>{title}</h1>
    {period && <p>{period}</p>}
    <DocKpiStrip items={kpis} />
    {tables.map((table, i) => (
      <section key={table.heading ?? i}>
        {table.heading && <h2>{table.heading}</h2>}
        <DocDataTable columns={table.columns} rows={table.rows} />
      </section>
    ))}
    <DocSignatureBlock provenance={shell.provenance} />
  </SileosDocShell>
);
