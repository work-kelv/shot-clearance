import { HEATMAP_MODES, type CellResult, type HeatmapMode } from '../engine/heatmapCalculator';
import type { LensBest } from './CourtView';
import { spotPhrase, targetPhrase } from './describe';
import { StatusBadge } from './StatusBadge';
import { StatTile, pct0 } from './ui';

interface Props {
  result: CellResult;
  pinned: boolean;
  best: CellResult;
  mode: HeatmapMode;
  shotLabel: string;
  shotReason: string;
  lensBests: LensBest[];
  answering?: string;
  onPin: (id: string | null) => void;
}

/** Coach view: one recommendation — shot, target, recovery, why, three numbers. */
export function RecommendationCard({ result, pinned, best, mode, shotLabel, shotReason, lensBests, answering, onPin }: Props) {
  const m = result.metrics;
  const lens = HEATMAP_MODES.find((x) => x.id === mode)!;
  const gap = best.score - result.score;
  return (
    <div className="flex flex-col gap-4" aria-live="polite">
      <header>
        <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
          {pinned ? 'Your pinned target' : `Recommended · ${lens.label} lens`}
        </div>
        <div className="mt-2 flex items-center justify-between gap-3">
          <StatusBadge status={result.status} size="lg" />
          <div className="text-right">
            <span className="font-mono text-3xl font-semibold text-white">{result.score}</span>
            <span className="text-sm text-slate-400"> / 100</span>
          </div>
        </div>
      </header>

      <dl className="space-y-2.5 text-sm">
        <div>
          <dt className="text-[11px] uppercase tracking-wider text-slate-400">Shot</dt>
          <dd className="font-medium text-white">{shotLabel}</dd>
          <dd className="text-xs text-slate-400">{shotReason}</dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-wider text-slate-400">Target</dt>
          <dd className="font-medium text-white">{targetPhrase(result)}</dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-wider text-slate-400">Then recover to ◆</dt>
          <dd className="font-medium text-white">{spotPhrase(m.recoverySpot)}</dd>
        </div>
      </dl>

      <p className="rounded-lg border border-white/10 bg-white/[0.04] p-3 text-sm leading-relaxed text-slate-100">
        <span className="font-semibold text-lime-200">Why: </span>
        {result.explanation}
      </p>

      <div className="grid grid-cols-3 gap-2">
        <StatTile label="Lands in" value={pct0(m.makeProb)} />
        <StatTile label="Win point" value={pct0(m.pointWinProb)} />
        <StatTile label="Their wing" value={pct0(m.wingStrength)} sub={`${m.opponentWing} comfort`} />
      </div>

      {pinned && gap > 0 && (
        <button
          type="button"
          onClick={() => onPin(null)}
          className="rounded-lg border border-sky-400/30 bg-sky-400/10 px-3 py-2 text-left text-xs text-sky-100 hover:bg-sky-400/20"
        >
          The best {lens.label.toLowerCase()} target scores {best.score} (+{gap}): {targetPhrase(best)}. Show it →
        </button>
      )}

      <section>
        <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Other ideas for this ball</h3>
        <div className="flex flex-col gap-1.5">
          {lensBests.map((lb) => (
            <button
              key={lb.mode}
              type="button"
              onClick={() => onPin(lb.result.cell.id)}
              className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-1.5 text-left text-xs hover:border-white/25 hover:bg-white/5"
            >
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-white/10 font-bold text-white">{lb.letter}</span>
              <span className="flex-1">
                <span className="font-medium text-slate-100">{lb.label}:</span>{' '}
                <span className="text-slate-300">{targetPhrase(lb.result)}</span>
              </span>
              <span className="font-mono text-slate-400">{pct0(lb.result.metrics.makeProb)} in</span>
            </button>
          ))}
        </div>
      </section>

      {answering && <p className="text-[11px] leading-snug text-slate-500">{answering}</p>}
    </div>
  );
}
