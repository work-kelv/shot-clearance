/**
 * Tactical trainers: Positioning, Placement and Shot Selection. Commit first (answers hidden), then
 * see the grade (Go / Risky / Avoid), the answer drawn on court, a short coach takeaway and, on
 * request, the analyst numbers. Attempts feed a per-category accuracy tracker that steers Next Drill
 * toward your weak areas.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { ProfiledRole, Profiles } from '../../appTypes';
import type { Vec2 } from '../../engine/courtGeometry';
import { HEATMAP_MODES, type HeatmapMode } from '../../engine/heatmapCalculator';
import { gradePlacement, drillStroke, lensMaps, PLACEMENT_BANDS, type PlacementResult } from '../../engine/drills/placement';
import { gradePositioning, POSITION_TOL, type PositioningMode, type PositioningResult } from '../../engine/drills/positioning';
import {
  BALANCE_LABEL,
  BOUNCE_LABEL,
  CATEGORY_LABEL,
  CATEGORY_ORDER,
  INTENT_BLURB,
  INTENT_LABEL,
  PRESSURE_LABEL,
  OPP_ZONE_LABEL,
  SCENARIOS,
  cardsOf,
  oppZone,
  incomingBadge,
  orient,
  randomScenario,
  scenarioById,
  type DrillGrade,
  type DrillScenario,
  type Intent,
} from '../../engine/drills/scenarios';
import { difficultyAnchor, gradeSelection, intentArc, situation, type SelectionResult } from '../../engine/drills/selection';
import { categoryStats, pickNext, TRAINER_LABEL, weakestCategory, type TrainerId } from '../../engine/drills/tracker';
import { resolveShotModel, type PlayerProfile } from '../../engine/shotModels';
import { spotPhrase, targetPhrase } from '../describe';
import type { DisplaySettings } from '../heatmapColors';
import { MatchupStrip } from '../MatchupStrip';
import { StatusBadge } from '../StatusBadge';
import { Section, Segmented, pct0 } from '../ui';
import { DrillCourt, type PlacementReveal } from './DrillCourt';
import { drillLog, useDrillLog } from './drillStore';

interface Props {
  trainer: TrainerId;
  profiles: Profiles;
  onProfile: (role: ProfiledRole, patch: Partial<PlayerProfile>) => void;
  display: DisplaySettings;
}

const STATUS = { go: 'cleared', risky: 'caution', avoid: 'denied' } as const;
const LENS_LABEL: Record<HeatmapMode, string> = Object.fromEntries(HEATMAP_MODES.map((m) => [m.id, m.label])) as Record<HeatmapMode, string>;

const INTRO: Record<TrainerId, string> = {
  positioning: 'Where do you stand as they hit? The red arrows are their two most dangerous replies. Cover both.',
  placement: 'You see the ball and your stroke. Pick the target before the heatmap is revealed.',
  selection: 'Read the ball (height, balance, pace) and pick the stroke before seeing the odds.',
};

type Outcome =
  | { kind: 'positioning'; r: PositioningResult; pick: Vec2 }
  | { kind: 'placement'; r: PlacementResult; reveal: PlacementReveal; pick: Vec2 }
  | { kind: 'selection'; r: SelectionResult };

function poolFor(trainer: TrainerId, mode: PositioningMode): DrillScenario[] {
  if (trainer !== 'positioning') return SCENARIOS;
  return SCENARIOS.filter((s) => (mode === 'return' ? s.category === 'returns' : s.category !== 'returns'));
}

const rootId = (id: string) => id.split('~')[0]!;

export function DrillsView({ trainer, profiles, onProfile, display }: Props) {
  const log = useDrillLog();
  const [mode, setMode] = useState<PositioningMode>('return');
  const pool = useMemo(() => poolFor(trainer, mode), [trainer, mode]);
  const [base, setBase] = useState<DrillScenario>(() => pickNext(poolFor(trainer, 'return'), drillLog.all(), trainer, null));
  const s = useMemo(() => orient(base, profiles.hitter), [base, profiles.hitter]);
  const [pick, setPick] = useState<Vec2 | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [analyst, setAnalyst] = useState(false);

  // A new drill or a changed matchup starts the drill again.
  useEffect(() => {
    setPick(null);
    setOutcome(null);
  }, [s, profiles.opponent]);

  const stats = useMemo(() => categoryStats(log, trainer), [log, trainer]);
  const weakest = weakestCategory(
    stats,
    CATEGORY_ORDER.filter((c) => pool.some((p) => p.category === c)),
  );

  const go = (next: DrillScenario) => {
    setBase(next);
    setPick(null);
    setOutcome(null);
  };
  const nextDrill = () => go(pickNext(pool, log, trainer, base.id));
  const retry = () => {
    setPick(null);
    setOutcome(null);
  };
  const changeMode = (m: PositioningMode) => {
    setMode(m);
    go(pickNext(poolFor(trainer, m), log, trainer, null));
  };

  const record = (grade: DrillGrade) =>
    drillLog.append({ trainer, category: s.category, scenario: rootId(s.id), grade, at: new Date().toISOString() });

  const commitSpot = () => {
    if (!pick) return;
    if (trainer === 'positioning') {
      const r = gradePositioning(s, pick);
      setOutcome({ kind: 'positioning', r, pick });
      record(r.grade);
    } else if (trainer === 'placement') {
      const maps = lensMaps(s, profiles.hitter, profiles.opponent);
      const r = gradePlacement(maps, pick);
      const reveal: PlacementReveal = {
        heatmap: maps[r.lens],
        bests: HEATMAP_MODES.map((m) => ({ mode: m.id, cell: maps[m.id].best })),
        recovery: maps['expected-value'].best.metrics.recoverySpot,
      };
      setOutcome({ kind: 'placement', r, reveal, pick });
      record(r.grade);
    }
  };
  const commitIntent = (intent: Intent) => {
    const r = gradeSelection(s, intent, difficultyAnchor(s, profiles.hitter, profiles.opponent));
    setOutcome({ kind: 'selection', r });
    record(r.grade);
  };

  const stroke = resolveShotModel(drillStroke(s), profiles.hitter);

  return (
    <main className="grid min-h-0 flex-1 grid-cols-1 gap-4 p-3 sm:p-4 lg:grid-cols-[280px_minmax(0,1fr)_370px]">
      {/* Left: setup and progress */}
      <aside className="order-3 min-w-0 min-h-0 overflow-y-auto rounded-xl border border-white/10 bg-white/[0.03] p-4 lg:order-none">
        <div className="flex flex-col gap-5">
          <Section title={`${TRAINER_LABEL[trainer]} trainer`}>
            <p className="text-xs leading-snug text-slate-300">{INTRO[trainer]}</p>
            {trainer === 'positioning' && (
              <div className="mt-2">
                <Segmented
                  value={mode}
                  options={[
                    { id: 'return', label: 'Serve Return' },
                    { id: 'recovery', label: 'Rally Recovery' },
                  ]}
                  onChange={changeMode}
                />
              </div>
            )}
          </Section>
          <Section title="Matchup">
            <MatchupStrip roles={['hitter', 'opponent']} profiles={profiles} onProfile={onProfile} />
            <p className="mt-1.5 text-[11px] text-slate-500">Drills are drawn for your hand; a left-hander sees them mirrored.</p>
          </Section>
          <Section title="Scenario">
            <label className="sr-only" htmlFor={`drill-${trainer}`}>
              Choose a scenario
            </label>
            <select
              id={`drill-${trainer}`}
              value={rootId(base.id)}
              onChange={(e) => {
                const next = scenarioById(e.target.value);
                if (next) go(next);
              }}
              className="w-full rounded-lg border border-white/15 bg-[var(--panel-bg,#0f1a17)] px-2 py-1.5 text-sm text-slate-100"
            >
              {CATEGORY_ORDER.filter((c) => pool.some((p) => p.category === c)).map((c) => (
                <optgroup key={c} label={CATEGORY_LABEL[c]}>
                  {pool
                    .filter((p) => p.category === c)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
            <button type="button" onClick={() => go(randomScenario(pool))} className="mt-2 w-full rounded-lg border border-white/20 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10">
              🎲 Randomize Scenario
            </button>
            {base.random && <p className="mt-1.5 text-[11px] text-slate-500">Random variation of "{base.title}": positions and pace nudged.</p>}
          </Section>
          <Section
            title="Your accuracy"
            aside={
              log.some((a) => a.trainer === trainer) ? (
                <button
                  type="button"
                  className="text-[11px] text-slate-500 hover:text-slate-300"
                  onClick={() => {
                    if (window.confirm(`Clear your ${TRAINER_LABEL[trainer]} accuracy history?`)) drillLog.clear(trainer);
                  }}
                >
                  Reset
                </button>
              ) : undefined
            }
          >
            <Tracker stats={stats.filter((st) => pool.some((p) => p.category === st.category))} />
            <p className="mt-2 text-[11px] leading-snug text-slate-500">
              {weakest
                ? `Next Drill leans toward your weakest area: ${CATEGORY_LABEL[weakest]}.`
                : 'Go = 1 point, Risky = ½, over your last 12 tries per area. Next Drill leans toward your weakest area.'}
            </p>
          </Section>
        </div>
      </aside>

      {/* Centre: court */}
      <section className="order-1 flex min-w-0 items-center justify-center lg:order-none lg:min-h-0" aria-label="Court">
        <DrillCourt
          trainer={trainer}
          scenario={s}
          display={display}
          pick={outcome?.kind === 'positioning' || outcome?.kind === 'placement' ? outcome.pick : pick}
          onPick={setPick}
          committed={outcome !== null}
          positioning={outcome?.kind === 'positioning' ? outcome.r.answer : null}
          placement={outcome?.kind === 'placement' ? outcome.reveal : null}
        />
      </section>

      {/* Right: the drill */}
      <aside className="order-2 min-w-0 min-h-0 overflow-y-auto rounded-xl border border-white/10 bg-white/[0.03] p-4 lg:order-none" aria-live="polite">
        <div className="flex flex-col gap-4">
          <Card step={`${TRAINER_LABEL[trainer]} · ${CATEGORY_LABEL[s.category]}`} title={s.title}>
            <p className="text-sm text-slate-200">{s.prompt}</p>
            <div className="flex flex-wrap gap-1.5">
              <Chip tone="amber">{incomingBadge(s)}</Chip>
              <Chip>{PRESSURE_LABEL[s.incoming.timePressure]}</Chip>
              {oppZone(s) !== 'baseline' && <Chip tone="rose">{OPP_ZONE_LABEL[oppZone(s)]}</Chip>}
              {trainer === 'placement' && <Chip tone="lime">Your stroke: {stroke.label} (auto)</Chip>}
            </div>
            {trainer === 'selection' && (
              <div className="grid grid-cols-3 gap-1.5">
                <Fact label="Height" value={BOUNCE_LABEL[s.incoming.bounceHeight]} />
                <Fact label="Balance" value={BALANCE_LABEL[s.balance]} />
                <Fact label="Pace" value={`${s.incoming.paceKmh} km/h`} />
              </div>
            )}

            {!outcome && trainer !== 'selection' && (
              <>
                <p className="text-xs text-slate-400">
                  {trainer === 'positioning'
                    ? pick
                      ? `You: ${spotPhrase(pick)}. Drag to adjust, then lock it in.`
                      : 'Click or drag on your half: where do you stand as they strike?'
                    : pick
                      ? 'Target set. Click again to move it, then lock it in.'
                      : 'Click a target on their half.'}
                </p>
                <PrimaryButton onClick={commitSpot} disabled={!pick}>
                  {trainer === 'positioning' ? 'Lock in position' : 'Lock in target'}
                </PrimaryButton>
              </>
            )}
            {!outcome && trainer === 'selection' && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                {cardsOf(s).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => commitIntent(k)}
                    className="rounded-lg border border-white/15 bg-black/20 p-2.5 text-left hover:border-lime-300/60 hover:bg-lime-300/[0.06]"
                  >
                    <div className="text-sm font-semibold text-white">{INTENT_LABEL[k]}</div>
                    <div className="text-[11px] leading-snug text-slate-400">{INTENT_BLURB[k]}</div>
                  </button>
                ))}
              </div>
            )}
          </Card>

          {outcome && (
            <ResultCard
              outcome={outcome}
              scenario={s}
              coach={s.coach[trainer]}
              analyst={analyst}
              onAnalyst={() => setAnalyst((a) => !a)}
              onNext={nextDrill}
              onRetry={retry}
            />
          )}
        </div>
      </aside>
    </main>
  );
}

// ── Result ────────────────────────────────────────────────────────────────────
function ResultCard({
  outcome,
  scenario: s,
  coach,
  analyst,
  onAnalyst,
  onNext,
  onRetry,
}: {
  outcome: Outcome;
  scenario: DrillScenario;
  coach: string;
  analyst: boolean;
  onAnalyst: () => void;
  onNext: () => void;
  onRetry: () => void;
}) {
  const grade = outcome.r.grade;
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-white/15 bg-black/20 p-3.5 text-sm text-slate-200">
      <div className="flex items-center justify-between gap-2">
        <StatusBadge status={STATUS[grade]} size="lg" />
        <span className="text-xs text-slate-400">{headline(outcome)}</span>
      </div>

      {outcome.kind === 'positioning' && <PositioningExplain r={outcome.r} />}
      {outcome.kind === 'placement' && <PlacementExplain r={outcome.r} />}
      {outcome.kind === 'selection' && <SelectionExplain r={outcome.r} scenario={s} />}

      <div className="rounded-lg border border-lime-300/30 bg-lime-300/[0.06] p-2.5">
        <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-lime-300/90">Coach takeaway</div>
        <p className="mt-0.5 text-sm leading-snug text-white">{coach}</p>
      </div>

      <button type="button" onClick={onAnalyst} aria-expanded={analyst} className="self-start text-xs text-slate-400 underline decoration-dotted underline-offset-2 hover:text-slate-200">
        {analyst ? 'Hide analyst details' : 'Analyst details'}
      </button>
      {analyst && <AnalystDetails outcome={outcome} scenario={s} />}

      <div className="flex gap-2">
        <PrimaryButton onClick={onNext}>Next drill →</PrimaryButton>
        <button type="button" onClick={onRetry} className="rounded-lg border border-white/20 px-3 py-1.5 text-sm text-slate-200 hover:bg-white/10">
          Retry
        </button>
      </div>
    </section>
  );
}

function headline(o: Outcome): string {
  switch (o.kind) {
    case 'positioning':
      return `${o.r.offM.toFixed(1)} m from the best spot`;
    case 'placement':
      return o.r.cell ? `${o.r.rating}/100 (${LENS_LABEL[o.r.lens]} lens)` : 'Out of the court';
    case 'selection':
      return INTENT_LABEL[o.r.pick];
  }
}

function PositioningExplain({ r }: { r: PositioningResult }) {
  const [a, b] = r.answer.threats;
  return (
    <div className="flex flex-col gap-1.5 text-xs leading-snug text-slate-300">
      <p className="text-sm text-white">{r.summary}</p>
      <p>
        The dashed cyan line splits the angle between the <b className="text-rose-200">{a.label}</b> and the <b className="text-rose-200">{b.label}</b>: from
        there the two balls are equally far away. Best spot: {spotPhrase(r.answer.optimal)}.
      </p>
      <p>{r.answer.depth.why}</p>
      <Legend
        items={[
          ['#67e8f9', 'Go zone (best spot)'],
          ['#fbb315', 'Risky zone'],
          ['rgba(253,164,175,0.8)', 'their two replies'],
        ]}
      />
    </div>
  );
}

function PlacementExplain({ r }: { r: PlacementResult }) {
  return (
    <div className="flex flex-col gap-1.5 text-xs leading-snug text-slate-300">
      {r.cell ? (
        <>
          <p className="text-sm text-white">Your target: {targetPhrase(r.cell)}.</p>
          <p>{r.cell.explanation}</p>
        </>
      ) : (
        <p className="text-sm text-white">That target is outside the court: an error before they even hit.</p>
      )}
      <p>
        Best target ({LENS_LABEL[r.lens]}): {targetPhrase(r.best)}, {pct0(r.best.metrics.makeProb)} make.
      </p>
      <Legend
        items={[
          ['#7dd3fc', 'S = Safe best'],
          ['#f5f5f4', 'B = Balanced best'],
          ['#fda4af', 'A = Attack best'],
          ['#a78bfa', 'recover here'],
        ]}
      />
      <p className="text-[11px] text-slate-500">
        Heatmap shown: {LENS_LABEL[r.lens]} lens. Go ≥ {PLACEMENT_BANDS.go}, Risky {PLACEMENT_BANDS.risky}–{PLACEMENT_BANDS.go - 1}, Avoid below.
      </p>
    </div>
  );
}

const INTENT_COLOUR: Record<Intent, string> = { drive: '#facc15', slice: '#38bdf8', block: '#c4b5fd', loop: '#4ade80', approach: '#fb923c', lob: '#f472b6' };

function SelectionExplain({ r, scenario: s }: { r: SelectionResult; scenario: DrillScenario }) {
  return (
    <div className="flex flex-col gap-2 text-xs leading-snug text-slate-300">
      <p className="text-sm text-white">{r.rule}</p>
      <ArcChart scenario={s} r={r} />
      <ul className="flex flex-col gap-1.5" aria-label="Make chance and how often the opponent can attack your reply, per stroke">
        {r.odds.map((o) => (
          <li key={o.intent} className={`rounded-lg border px-2.5 py-2 ${o.intent === r.pick ? 'border-white/30 bg-white/[0.06]' : 'border-white/10'}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0">
                <span className="mr-1.5 inline-block size-2.5 rounded-sm align-middle" style={{ background: INTENT_COLOUR[o.intent] }} aria-hidden />
                <span className="font-medium text-slate-100">{INTENT_LABEL[o.intent]}</span>
                {o.intent === r.pick && <span className="ml-1 text-[10px] text-slate-400">(your pick)</span>}
              </span>
              <StatusBadge status={STATUS[s.cards[o.intent] ?? 'avoid']} />
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-3">
              <Bar label="Make" value={o.makePct} colour="#4ade80" />
              <Bar label="Opp. attacks" value={o.attackPct} colour="#fb7185" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Bar({ label, value, colour }: { label: string; value: number; colour: string }) {
  return (
    <div>
      <div className="flex justify-between text-[11px]">
        <span className="text-slate-400">{label}</span>
        <span className="font-mono tabular-nums text-slate-100">{value}%</span>
      </div>
      <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full" style={{ width: `${value}%`, background: colour }} />
      </div>
    </div>
  );
}

/** Side view: each stroke's flight over the net, so the margin difference is visible. */
function ArcChart({ scenario: s, r }: { scenario: DrillScenario; r: SelectionResult }) {
  const arcs = r.odds.map((o) => ({ intent: o.intent, arc: intentArc(s, o.intent) }));
  const maxL = Math.max(...arcs.map((a) => a.arc.length), arcs[0]!.arc.netDist + 11.885) + 1;
  const W = 330;
  const H = 140;
  const pad = 6;
  // Tall enough for the highest arc (a lob peaks well above a drive).
  let peak = 0;
  for (const { arc } of arcs) for (let i = 0; i <= 40; i++) peak = Math.max(peak, arc.h((arc.length * i) / 40));
  const maxH = Math.max(3.8, peak + 0.3);
  const x = (d: number) => pad + (d / maxL) * (W - 2 * pad);
  const y = (h: number) => H - 14 - (Math.min(h, maxH) / maxH) * (H - 24);
  const net = arcs[0]!.arc.netDist;
  return (
    <figure className="m-0">
      <figcaption className="mb-1 text-[11px] text-slate-500">Side view: flight of each option (height vs distance)</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Side view of each stroke's flight over the net">
        <line x1={pad} y1={y(0)} x2={W - pad} y2={y(0)} stroke="rgba(226,232,240,0.35)" strokeWidth={1} />
        <line x1={x(net)} y1={y(0)} x2={x(net)} y2={y(0.914)} stroke="#e2e8f0" strokeWidth={2} />
        <text x={x(net)} y={H - 2} textAnchor="middle" fontSize={9} fill="#94a3b8">
          net
        </text>
        <line x1={x(net + 11.885)} y1={y(0)} x2={x(net + 11.885)} y2={y(0) + 4} stroke="#94a3b8" strokeWidth={1} />
        <text x={x(net + 11.885)} y={H - 2} textAnchor="end" fontSize={9} fill="#94a3b8">
          their baseline
        </text>
        <text x={x(0)} y={H - 2} textAnchor="start" fontSize={9} fill="#94a3b8">
          you
        </text>
        {arcs.map(({ intent, arc }) => {
          const pts: string[] = [];
          for (let i = 0; i <= 40; i++) {
            const d = (arc.length * i) / 40;
            pts.push(`${x(d).toFixed(1)},${y(Math.max(0, arc.h(d))).toFixed(1)}`);
          }
          const mine = intent === r.pick;
          return (
            <polyline
              key={intent}
              points={pts.join(' ')}
              fill="none"
              stroke={INTENT_COLOUR[intent]}
              strokeWidth={mine ? 3 : 1.75}
              strokeOpacity={mine || r.best.includes(intent) ? 1 : 0.55}
              strokeLinecap="round"
            />
          );
        })}
      </svg>
    </figure>
  );
}

function AnalystDetails({ outcome: o, scenario: s }: { outcome: Outcome; scenario: DrillScenario }) {
  const rows: [string, string][] = [];
  if (o.kind === 'positioning') {
    const a = o.r.answer;
    rows.push(
      ['Lateral miss (from bisector)', `${o.r.lateralM >= 0 ? '+' : ''}${o.r.lateralM.toFixed(2)} m (Go ≤ ${POSITION_TOL.goLat}, Risky ≤ ${POSITION_TOL.riskyLat})`],
      ['Depth miss', `${o.r.depthM >= 0 ? '+' : ''}${o.r.depthM.toFixed(2)} m (Go ≤ ${POSITION_TOL.goDepth}, Risky ≤ ${POSITION_TOL.riskyDepth})`],
      ['Optimal spot (x, y)', `${a.optimal.x.toFixed(2)}, ${a.optimal.y.toFixed(2)} m`],
      ['Their contact', `${a.threats[0].from.x.toFixed(1)}, ${a.threats[0].from.y.toFixed(1)} m`],
      ...a.threats.map((t): [string, string] => [`Threat: ${t.label}`, `→ ${t.to.x.toFixed(1)}, ${t.to.y.toFixed(1)} m`]),
      ['Depth rule', a.depth.move],
    );
  } else if (o.kind === 'placement') {
    const m = o.r.cell?.metrics;
    rows.push(['Rating', `${o.r.rating}/100 in the ${LENS_LABEL[o.r.lens]} lens (squared min–max scale)`]);
    if (m)
      rows.push(
        ['Make', pct0(m.makeProb)],
        ['Outright winner', pct0(m.winnerProb)],
        ['Forced error', pct0(m.forcedErrorProb)],
        ['Opponent reach ratio', `${m.reachRatio.toFixed(2)} (> 1 = out of reach)`],
        ['Pressure / attackability', `${pct0(m.pressure)} / ${pct0(m.attackability)}`],
        ['Net clearance', `${m.netClearanceM.toFixed(2)} m at ${m.paceKmh.toFixed(0)} km/h`],
        ['Their wing', `${m.opponentWing} at ${m.opponentContactHeightM.toFixed(2)} m`],
      );
    rows.push(['Raw best score', `${o.r.best.score.toFixed(0)}`]);
  } else {
    const q = situation(s);
    const flags = (Object.keys(q) as (keyof typeof q)[]).filter((k) => q[k]);
    rows.push(['Situation flags', flags.join(', ') || 'none']);
    for (const x of o.r.odds) rows.push([INTENT_LABEL[x.intent], `make ${x.makePct}% · opp attacks ${x.attackPct}% · value ${x.value.toFixed(2)}`]);
    rows.push(['Value', 'make − 0.55 × opponent attacks']);
  }
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-lg border border-white/10 bg-black/30 p-2.5 font-mono text-[11px] text-slate-300">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-slate-500">{k}</dt>
          <dd className="m-0">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

// ── Small pieces ─────────────────────────────────────────────────────────────
function Tracker({ stats }: { stats: ReturnType<typeof categoryStats> }) {
  return (
    <ul className="flex flex-col gap-2">
      {stats.map((st) => (
        <li key={st.category}>
          <div className="flex items-baseline justify-between text-xs">
            <span className="text-slate-200">{CATEGORY_LABEL[st.category]}</span>
            <span className="font-mono text-slate-400">
              {st.accuracy === null ? '—' : pct0(st.accuracy)} <span className="text-slate-500">({st.attempts})</span>
            </span>
          </div>
          <div className="mt-1 flex h-1.5 gap-[2px] overflow-hidden rounded-full bg-white/10" aria-hidden>
            {st.attempts > 0 && (
              <>
                <div style={{ flex: st.go, background: '#0aac23' }} />
                <div style={{ flex: st.risky, background: '#fbb315' }} />
                <div style={{ flex: st.avoid, background: '#dc3c3d' }} />
              </>
            )}
          </div>
          {st.attempts > 0 && (
            <div className="mt-0.5 text-[10.5px] text-slate-500">
              ✓ {st.go} Go · ! {st.risky} Risky · ✕ {st.avoid} Avoid
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function Legend({ items }: { items: [string, string][] }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400">
      {items.map(([c, l]) => (
        <span key={l} className="inline-flex items-center gap-1">
          <span className="inline-block size-2.5 rounded-full ring-1 ring-slate-500/60" style={{ background: c }} aria-hidden />
          {l}
        </span>
      ))}
    </div>
  );
}

function Card({ step, title, children }: { step: string; title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 rounded-xl border border-lime-300/25 bg-lime-300/[0.04] p-3.5 text-sm text-slate-200">
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-lime-300/80">{step}</div>
        <h2 className="text-base font-semibold text-white">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function Chip({ children, tone }: { children: ReactNode; tone?: 'amber' | 'lime' | 'rose' }) {
  const cls =
    tone === 'rose'
      ? 'border-rose-300/60 font-medium text-white'
      : tone === 'amber' ? 'border-amber-400/70 font-medium text-white' : tone === 'lime' ? 'border-lime-300/50 text-white' : 'border-white/20 text-slate-300';
  return <span className={`rounded-full border px-2 py-0.5 text-[11px] ${cls}`}>{children}</span>;
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-white/10 bg-black/20 px-2 py-1.5">
      <div className="text-[10px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className="text-xs font-semibold text-white">{value}</div>
    </div>
  );
}

function PrimaryButton({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex-1 rounded-lg bg-lime-300 px-3 py-2 text-sm font-semibold text-[var(--on-accent,#0b1411)] hover:bg-lime-200 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}
