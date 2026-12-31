/** Builds a SILEOS Word document from issued provenance and plain content. */
import {
  Document, Footer, Header, HeadingLevel, Packer, PageNumber, Paragraph, TabStopType, TextRun,
} from "docx";
import { BRAND_NAME, NEUTRAL, PRODUCT_THEME } from "../documentTheme";
import { footerText } from "../pdf/printProvenance";
import type { DocContent, DocumentProvenance } from "../types";
import { callout, dataTable, provenanceBox } from "./blocks";
import { A4, MARGIN, MONO, hex, styles } from "./sileosDocxTheme";

const small = { size: 15, color: hex(NEUTRAL.muted) };

export function sileosDocument(p: DocumentProvenance, content: DocContent): Document {
  const theme = PRODUCT_THEME[p.product];
  const header = new Header({ children: [new Paragraph({
    tabStops: [{ type: TabStopType.RIGHT, position: A4.width - 2 * MARGIN }],
    children: [
      new TextRun({ text: `${BRAND_NAME}  |  ${p.institutionName ?? theme.badge}`, bold: true, size: 18 }),
      new TextRun({ text: `\t${p.reportId}`, font: MONO, size: 16, color: hex(theme.accentDeep) }),
    ],
  })] });
  const footer = new Footer({ children: [new Paragraph({ children: [
    new TextRun({ text: `${footerText(p)} · Page `, ...small }),
    new TextRun({ children: [PageNumber.CURRENT], ...small }),
    new TextRun({ text: " of ", ...small }),
    new TextRun({ children: [PageNumber.TOTAL_PAGES], ...small }),
  ] })] });

  return new Document({
    creator: `${p.generatedBy.name} (${p.generatedBy.role})`,
    title: `${p.documentTitle} - ${p.reportId}`,
    description: `Generated via ${BRAND_NAME} | Report ID: ${p.reportId}`,
    styles: styles(p.product),
    sections: [{
      properties: { page: { size: A4, margin: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN } } },
      headers: { default: header },
      footers: { default: footer },
      children: [
        new Paragraph({ heading: HeadingLevel.HEADING_1, text: p.documentTitle }),
        provenanceBox(p),
        ...(content.meta ?? []).map(([label, value]) => new Paragraph({
          children: [new TextRun({ text: `${label}: `, bold: true }), new TextRun(value)],
        })),
        ...(content.paragraphs ?? []).map((text) => new Paragraph({ text, spacing: { after: 100 } })),
        ...(content.tables ?? []).flatMap((table) => [new Paragraph(""), dataTable(table)]),
        ...(content.callout ? [callout(content.callout, p.product)] : []),
        new Paragraph({ spacing: { before: 200 }, children: [new TextRun({ text: `Verify: ${p.verifyUrl}`, ...small })] }),
      ],
    }],
  });
}

export const buildSileosDocx = (p: DocumentProvenance, content: DocContent): Promise<Blob> =>
  Packer.toBlob(sileosDocument(p, content));
