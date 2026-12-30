export const rupees = (value: number | null | undefined) => (value == null ? "Not set" : `₹${value.toLocaleString("en-IN")}`);
export const day = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";
export const words = (value: string) => value.toLowerCase().replace(/[_.]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
export const errorText = (error: unknown, fallback: string) =>
  (error as { response?: { data?: { detail?: string } } })?.response?.data?.detail || fallback;
export const card = "min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:border-slate-300/90";
export const field = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm";
