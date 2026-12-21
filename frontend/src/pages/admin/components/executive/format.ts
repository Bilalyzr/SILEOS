/** Safe number formatting for the executive dashboard: a missing, NaN or infinite value always reads as zero, never blank. */
const finite = (n: unknown): number => (typeof n === "number" && Number.isFinite(n) ? n : 0);

export const count = (n: unknown) => new Intl.NumberFormat("en-IN").format(Math.round(finite(n)));
export const percent = (n: unknown, digits = 1) => `${finite(n).toFixed(digits).replace(/\.0$/, "")}%`;

/** ₹0, ₹4,200, ₹1.48 L, ₹1.48 Cr (Indian lakh and crore). */
export function rupees(n: unknown): string {
  const v = finite(n);
  const abs = Math.abs(v);
  const trim = (x: number) => x.toFixed(2).replace(/\.?0+$/, "");
  if (abs >= 1e7) return `₹${trim(v / 1e7)} Cr`;
  if (abs >= 1e5) return `₹${trim(v / 1e5)} L`;
  return `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(v))}`;
}

export const signedPercent = (n: number | null | undefined) => (n === null || n === undefined || !Number.isFinite(n) ? "" : `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`);
