/** Minimal CSV reader for the student import: quoted fields, commas and a header row. */
export interface CsvStudent { full_name: string; email: string; batch: string }

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const push = () => { row.push(cell.trim()); cell = ""; };
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i += 1; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") push();
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i += 1;
      push();
      if (row.some((x) => x !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  push();
  if (row.some((x) => x !== "")) rows.push(row);
  return rows;
}

const ALIASES: Record<keyof CsvStudent, string[]> = {
  full_name: ["full_name", "name", "student", "student_name", "full name", "student name"],
  email: ["email", "email_address", "e-mail"],
  batch: ["batch", "batch_code", "class", "section"],
};

/** Returns the students, or an error naming the missing column. */
export function toStudents(table: string[][]): { rows: CsvStudent[]; error?: string } {
  if (table.length === 0) return { rows: [], error: "The file is empty." };
  const header = table[0].map((h) => h.toLowerCase().trim());
  const col = (k: keyof CsvStudent) => header.findIndex((h) => ALIASES[k].includes(h));
  const idx = { full_name: col("full_name"), email: col("email"), batch: col("batch") };
  if (idx.full_name < 0 || idx.email < 0) return { rows: [], error: "The first row must name the columns: name, email and (optionally) batch." };
  return { rows: table.slice(1).map((r) => ({ full_name: r[idx.full_name] ?? "", email: r[idx.email] ?? "", batch: idx.batch >= 0 ? r[idx.batch] ?? "" : "" })) };
}
