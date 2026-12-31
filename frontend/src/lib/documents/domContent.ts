/** Reads the visible tables and text of a printed block, for its Word version. */
import type { DocContent, DocTable } from "./types";

const clean = (text: string | null) => (text ?? "").replace(/\s+/g, " ").trim();
const SKIP = "button, input, select, textarea, script, style, svg, .print\\:hidden";

export function domContent(element: HTMLElement): DocContent {
  const copy = element.cloneNode(true) as HTMLElement;
  copy.querySelectorAll(SKIP).forEach((node) => node.remove());
  const tables: DocTable[] = [];
  copy.querySelectorAll("table").forEach((table) => {
    const [head, ...body] = Array.from(table.querySelectorAll("tr")).map((row) =>
      Array.from(row.querySelectorAll("th, td")).map((cell) => clean(cell.textContent)));
    if (head?.length) tables.push({ columns: head, rows: body });
    table.remove();
  });
  const paragraphs: string[] = [];
  const walk = (node: Element) => {
    const blocks = Array.from(node.children).filter((child) => !/^(SPAN|B|STRONG|EM|I|A|SMALL)$/.test(child.tagName));
    if (blocks.length) blocks.forEach(walk);
    else if (clean(node.textContent)) paragraphs.push(Array.from(node.childNodes).map((n) => clean(n.textContent)).filter(Boolean).join(" "));
  };
  walk(copy);
  return { paragraphs, tables };
}
