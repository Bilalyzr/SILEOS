/** Reusable blocks for SILEOS documents. */
import type { ReactNode } from "react";
import { BADGE, PRODUCT_THEME } from "../documentTheme";
import type { DocTable, DocumentProvenance } from "../types";

type Pairs = [string, string][];

export const DocMetaGrid = ({ items }: { items: Pairs }) => (
  <dl className="sileos-grid">
    {items.map(([label, value]) => (
      <div key={label}><dt style={{ fontSize: 11 }}>{label}</dt><dd><strong>{value}</strong></dd></div>
    ))}
  </dl>
);

export const DocKpiStrip = ({ items }: { items: Pairs }) => (
  <div className="sileos-grid">
    {items.map(([label, value]) => (
      <div key={label} className="sileos-card doc-card">
        <div style={{ fontSize: 11 }}>{label}</div>
        <div className="sileos-mono" style={{ fontSize: 18, fontWeight: 700 }}>{value}</div>
      </div>
    ))}
  </div>
);

export const DocDataTable = ({ columns, rows }: DocTable) => (
  <table>
    <thead><tr>{columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
    <tbody>{rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j} className="sileos-mono">{cell}</td>)}</tr>)}</tbody>
  </table>
);

export const DocCallout = ({ provenance, children }: { provenance: DocumentProvenance; children: ReactNode }) => {
  const theme = PRODUCT_THEME[provenance.product];
  return <div className="doc-card" style={{ background: theme.tint, borderLeft: `4px solid ${theme.accent}`, padding: "8px 12px" }}>{children}</div>;
};

export const DocStatusStamp = ({ tone, children }: { tone: keyof typeof BADGE; children: ReactNode }) => (
  <span className="sileos-pill" style={{ color: BADGE[tone].ink, background: BADGE[tone].bg }}>{children}</span>
);

export const DocSignatureBlock = ({ provenance }: { provenance: DocumentProvenance }) => (
  <div className="sileos-sign signature-block">
    <figure><img src={provenance.qrDataUrl} alt={`Verify ${provenance.reportId}`} width={84} height={84} /><figcaption>Scan to verify</figcaption></figure>
    <div className="line">Official Seal</div>
    <div className="line">Authorized Signatory</div>
  </div>
);
