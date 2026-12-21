/** Score distribution in ten bands (percentage of maximum marks). Plain bars, so it renders in any container. */
export function ScoreChart({ bands }: { bands: readonly { label: string; count: number }[] }) {
  const top = Math.max(1, ...bands.map((b) => b.count));
  return (
    <div className="space-y-1" role="img" aria-label="Score distribution" data-testid="score-chart">
      {bands.map((b) => (
        <div key={b.label} className="flex items-center gap-2 text-xs">
          <span className="w-12 shrink-0 text-right tabular-nums text-ink-500">{b.label}</span>
          <div className="h-3 flex-1 rounded bg-limestone-200"><div className="h-full rounded bg-copper-500" style={{ width: `${(b.count / top) * 100}%` }} /></div>
          <span className="w-6 tabular-nums">{b.count}</span>
        </div>
      ))}
    </div>
  );
}
