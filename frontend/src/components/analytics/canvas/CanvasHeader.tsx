import { Link } from "react-router-dom";
import { TIME_RANGES, type TimeRange } from "../ranges";

export interface CanvasHeaderProps<R extends string = TimeRange> {
  title: string;
  subtitle?: string;
  range?: R;
  onRangeChange?: (range: R) => void;
  /** The period buttons, in order. Defaults to 7D / 30D / Term. */
  rangeOptions?: readonly { value: R; label: string }[];
  /** At most ONE primary CTA is rendered. */
  cta?: { label: string; onClick?: () => void; to?: string };
}

const CTA = "inline-flex items-center justify-center whitespace-nowrap rounded-xl bg-[#EA580C] px-4 py-2 text-sm font-medium text-white shadow-sm shadow-orange-600/20 transition-colors hover:bg-[#C2410C]";

export function CanvasHeader<R extends string = TimeRange>({ title, subtitle, range, onRangeChange, rangeOptions, cta }: CanvasHeaderProps<R>) {
  const options = rangeOptions ?? (TIME_RANGES.filter((r) => r !== "YTD").map((r) => ({ value: r, label: r })) as unknown as readonly { value: R; label: string }[]);
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {subtitle ? <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p> : null}
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {range && onRangeChange ? (
          <div className="flex rounded-xl border border-slate-200 bg-white p-1" role="group" aria-label="Time range">
            {options.map(({ value, label }) => (
              <button key={value} type="button" aria-pressed={range === value} onClick={() => onRangeChange(value)}
                className={`whitespace-nowrap rounded-lg px-3 py-1 text-xs font-medium transition-colors ${range === value ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"}`}>
                {label}
              </button>
            ))}
          </div>
        ) : null}
        {cta ? cta.to ? <Link to={cta.to} className={CTA}>{cta.label}</Link> : <button type="button" onClick={cta.onClick} className={CTA}>{cta.label}</button> : null}
      </div>
    </div>
  );
}
