/** Post-point replay: step through your decisions with what each one cost and why. */
import { TAG_LABEL, reviewSummary, type ReviewSeverity, type ReviewStep } from '../../engine/rally/review';
import { pct0 } from '../ui';

const SEV: Record<ReviewSeverity, { label: string; dot: string; pill: string }> = {
  good: { label: 'Good', dot: 'bg-emerald-400', pill: 'bg-emerald-500 text-white' },
  minor: { label: 'Small mistake', dot: 'bg-amber-400', pill: 'bg-amber-400 text-[#0b1411]' },
  costly: { label: 'Costly', dot: 'bg-rose-500', pill: 'bg-rose-500 text-white' },
};
const KIND: Record<ReviewStep['kind'], string> = { meet: 'Meeting the ball', shot: 'Target', recover: 'Recovery' };

export function PointReview({
  steps,
  index,
  onIndex,
  playing,
  onPlaying,
  onDone,
}: {
  steps: ReviewStep[];
  index: number;
  onIndex: (i: number) => void;
  playing: boolean;
  onPlaying: (p: boolean) => void;
  onDone: () => void;
}) {
  const st = steps[index]!;
  const sev = SEV[st.severity];
  const lost = st.mineWin !== undefined && st.bestWin !== undefined ? st.bestWin - st.mineWin : null;
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-sky-300/30 bg-sky-300/[0.05] p-3.5 text-sm text-slate-200" aria-live="polite">
      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-sky-200/90">
        <span>
          Point review · {index + 1}/{steps.length} · {KIND[st.kind]}
        </span>
        <span className={`rounded-full px-2 py-0.5 normal-case tracking-normal ${sev.pill}`}>{sev.label}</span>
      </div>
      <div>
        <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold text-white">
          {st.title}
          {st.decisive && <span className="rounded-full border border-rose-300/60 px-2 py-0.5 text-[11px] font-semibold text-rose-200">Turning point</span>}
        </h2>
        <p className="mt-1 text-[13px] leading-snug text-slate-200">{st.detail}</p>
      </div>
      {st.mineWin !== undefined && st.bestWin !== undefined && (
        <div className="flex flex-col gap-1 text-[11px]">
          <WinBar label="Your choice" value={st.mineWin} cls={sev.dot} />
          <WinBar label="Best choice" value={st.bestWin} cls="bg-sky-300" />
          {lost !== null && lost >= 0.01 && <span className="text-slate-400">Cost: {Math.round(lost * 100)} points of win chance.</span>}
        </div>
      )}
      <p className="text-[11px] text-slate-500">
        {st.kind === 'shot'
          ? 'On court: every zone rated for that ball (★ best, your zone outlined); ⚡ = chance to end the point there.'
          : st.kind === 'meet'
            ? 'On court: their ball (bounce, rise, top, drop), where you met it, and the best spot ◆.'
            : 'On court: where you stopped and the best recovery spot ◆.'}
      </p>
      <div className="flex gap-2">
        <button type="button" onClick={() => onIndex(Math.max(0, index - 1))} disabled={index === 0} className="rounded-lg border border-white/20 px-3 py-2 text-sm disabled:opacity-35 lg:py-1.5">
          ◀
        </button>
        <button type="button" onClick={() => onPlaying(!playing)} className="rounded-lg border border-white/20 px-3 py-2 text-sm lg:py-1.5" aria-label={playing ? 'Pause replay' : 'Play replay'}>
          {playing ? '⏸' : '▶'}
        </button>
        <button
          type="button"
          onClick={() => (index < steps.length - 1 ? onIndex(index + 1) : onDone())}
          className="flex-1 rounded-lg bg-lime-300 px-3 py-2 text-sm font-semibold text-[var(--on-accent,#0b1411)] lg:py-1.5"
        >
          {index < steps.length - 1 ? 'Next decision ▸' : 'Done'}
        </button>
      </div>
      <div className="border-t border-white/10 pt-2">
        <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Your decisions</div>
        <p className="mb-1.5 text-[11px] text-slate-400">{reviewSummary(steps)}</p>
        <ol className="flex flex-col gap-0.5">
          {steps.map((s, i) => (
            <li key={i}>
              <button
                type="button"
                onClick={() => {
                  onPlaying(false);
                  onIndex(i);
                }}
                className={`flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-xs lg:py-1 ${i === index ? 'bg-white/10 text-white' : 'text-slate-300 hover:bg-white/5'}`}
              >
                <span className={`h-2 w-2 shrink-0 rounded-full ${SEV[s.severity].dot}`} />
                <span className="w-16 shrink-0 text-slate-500">{KIND[s.kind].split(' ')[0]}</span>
                <span className="min-w-0 flex-1 truncate">{TAG_LABEL[s.tags[0]!]}</span>
                {s.decisive && <span className="text-rose-300">◆</span>}
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function WinBar({ label, value, cls }: { label: string; value: number; cls: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-20 shrink-0 text-slate-400">{label}</span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
        <div className={`h-full rounded-full ${cls}`} style={{ width: `${Math.round(value * 100)}%` }} />
      </div>
      <span className="w-9 text-right font-mono text-slate-200">{pct0(value)}</span>
    </div>
  );
}
