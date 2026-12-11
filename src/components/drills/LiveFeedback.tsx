/** Feedback cards for the live (in-rally) Placement and Shot Selection trainers. */
import type { LiveSelection } from '../../engine/drills/live';
import type { PlacementResult } from '../../engine/drills/placement';
import type { PatternCheck } from '../../engine/drills/patterns';
import { INTENT_LABEL, type DrillGrade, type Intent } from '../../engine/drills/scenarios';
import { coachRule } from '../../engine/drills/selection';
import { zoneLabel } from '../../engine/drills/zones';
import { GRADE_FILL } from '../courtAids';
import { StatusBadge } from '../StatusBadge';
import { pct0 } from '../ui';

export const DRILL_STATUS = { go: 'cleared', risky: 'caution', avoid: 'denied' } as const;

/** `session`: this visit's live placement ratings against the current persona, newest last. */
export function LiveZoneResult({
  r,
  session,
  persona,
  shape,
  check,
}: {
  r: PlacementResult;
  session?: { rating: number; grade: DrillGrade }[];
  persona?: string;
  /** How the ball travelled (height over the net, spin, change of direction). */
  shape?: string;
  /** Pattern drill: did this shot follow the pattern? */
  check?: PatternCheck | null;
}) {
  const z = r.zone;
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-white/15 bg-black/20 p-3.5 text-sm text-slate-200">
      <div className="flex items-center justify-between gap-2">
        <StatusBadge status={DRILL_STATUS[r.grade]} size="lg" />
        <span className="text-xs text-slate-400">{z ? `${zoneLabel(z.zone)} · ${z.rating}/100` : 'Out of the court'}</span>
      </div>
      {z && (
        <p className="text-xs text-slate-300">
          Aiming there: {pct0(z.value.makeProb)} land in, {pct0(z.value.pointWinProb)} of points won.
        </p>
      )}
      {shape && <p className="text-xs text-slate-300">Shape: {shape}.</p>}
      {check && (
        <p className={`text-xs font-medium ${check.ok ? 'text-lime-200' : 'text-rose-200'}`}>
          {check.ok ? `✓ On pattern: ${check.wanted}.` : `✕ Off pattern: it wanted ${check.wanted}.`}
        </p>
      )}
      <p className="text-xs text-slate-300">
        Best zone: <b className="text-white">{zoneLabel(r.best.zone)}</b> ({pct0(r.best.value.makeProb)} in, {pct0(r.best.value.pointWinProb)} won).
        {z && z.zone.id !== r.best.zone.id && z.rating >= 100 ? ' Yours is joint best; the ★ just wins a few more points.' : " Every zone's rating is on the court (★ = best)."}
      </p>
      {session && session.length > 1 && (
        <p className="border-t border-white/10 pt-2 text-[11px] text-slate-400">
          This session{persona ? ` vs ${persona}` : ''}: <b className="text-slate-200">{session.length}</b> balls · average rating{' '}
          <b className="text-slate-200">{Math.round(session.reduce((a, x) => a + x.rating, 0) / session.length)}</b> · Go{' '}
          <b className="text-slate-200">{pct0(session.filter((x) => x.grade === 'go').length / session.length)}</b>
          {session.length >= 6 && <> · last 5: {session.slice(-5).map((x) => (x.grade === 'go' ? '✓' : x.grade === 'risky' ? '!' : '✕')).join(' ')}</>}
        </p>
      )}
    </section>
  );
}

export function LiveSelectionResult({ sel, pick }: { sel: LiveSelection; pick: Intent }) {
  const grade: DrillGrade = sel.grades[pick] ?? 'avoid';
  const rows = [...sel.odds].sort((a, b) => b.value - a.value);
  return (
    <section className="flex flex-col gap-2.5 rounded-xl border border-white/15 bg-black/20 p-3.5 text-sm text-slate-200">
      <div className="flex items-center justify-between gap-2">
        <StatusBadge status={DRILL_STATUS[grade]} size="lg" />
        <span className="text-xs text-slate-400">{INTENT_LABEL[pick]}</span>
      </div>
      <p className="text-sm text-white">{coachRule(sel.scenario)}</p>
      <ul className="flex flex-col gap-1.5" aria-label="Make chance and how often the opponent attacks your reply, per stroke">
        {rows.map((o) => {
          const g = sel.grades[o.intent] ?? 'avoid';
          return (
            <li key={o.intent} className={`rounded-lg border p-2 text-xs ${o.intent === pick ? 'border-white/40 bg-white/[0.06]' : 'border-white/10'}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-white">
                  {INTENT_LABEL[o.intent]}
                  {o.intent === pick && <span className="ml-1 font-normal text-slate-400">(your pick)</span>}
                </span>
                <span className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-white" style={{ background: GRADE_FILL[g] }}>
                  {g === 'go' ? 'GO' : g === 'risky' ? 'RISKY' : 'AVOID'}
                </span>
              </div>
              <div className="mt-1 grid grid-cols-2 gap-3 text-[11px] text-slate-400">
                <Bar label="Make" pct={o.makePct} colour="#4ade80" />
                <Bar label="Opp. attacks" pct={o.attackPct} colour="#fb7185" />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Bar({ label, pct, colour }: { label: string; pct: number; colour: string }) {
  return (
    <div>
      <div className="flex justify-between">
        <span>{label}</span>
        <span className="font-mono text-slate-300">{pct}%</span>
      </div>
      <div className="mt-0.5 h-1.5 rounded-full bg-white/10">
        <div className="h-1.5 rounded-full" style={{ width: `${pct}%`, background: colour }} />
      </div>
    </div>
  );
}
