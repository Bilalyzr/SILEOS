/** Fee receipts, invoices, counter reconciliations and expense vouchers. */
import type { DocTable } from "../types";
import { DocDataTable, DocMetaGrid, DocSignatureBlock, DocStatusStamp } from "./SileosDocBlocks";
import { SileosDocShell, type ShellProps } from "./SileosDocShell";

interface Props extends Omit<ShellProps, "children" | "docType"> {
  title: string;
  meta: [string, string][];
  lines: DocTable;
  total: string;
  paid?: boolean;
}

export const TransactionalDocTemplate = ({ title, meta, lines, total, paid, ...shell }: Props) => (
  <SileosDocShell {...shell} docType="Transaction record" watermark={shell.watermark ?? (paid ? "PAID" : undefined)}>
    <h1>{title}</h1>
    <DocStatusStamp tone={paid ? "emerald" : "amber"}>{paid ? "PAID" : "PAYMENT DUE"}</DocStatusStamp>
    <DocMetaGrid items={meta} />
    <DocDataTable {...lines} />
    <p style={{ textAlign: "right" }}>Total: <strong className="sileos-mono">{total}</strong></p>
    <DocSignatureBlock provenance={shell.provenance} />
  </SileosDocShell>
);
