/** Word styling: colours as docx hex, sizes in half-points, lengths in twips. */
import { BorderStyle } from "docx";
import { NEUTRAL, PRODUCT_THEME, type ProductCode } from "../documentTheme";

export const hex = (colour: string) => colour.replace("#", "");
export const MARGIN = 935; // 16.5mm
export const A4 = { width: 11906, height: 16838 };
export const FONT = "Calibri";
export const MONO = "Consolas";

export const edge = (colour: string = NEUTRAL.border, size = 4) => ({
  style: BorderStyle.SINGLE, size, color: hex(colour),
});

export const styles = (product: ProductCode) => ({
  default: { document: { run: { font: FONT, size: 21, color: hex(NEUTRAL.ink) } } },
  paragraphStyles: [
    {
      id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
      run: { size: 36, bold: true, color: hex(NEUTRAL.navy) },
      paragraph: {
        spacing: { after: 160 },
        border: { bottom: edge(PRODUCT_THEME[product].accent, 18) },
      },
    },
    {
      id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
      run: { size: 26, bold: true, color: hex(NEUTRAL.navy) },
      paragraph: { spacing: { before: 200, after: 120 } },
    },
  ],
});
