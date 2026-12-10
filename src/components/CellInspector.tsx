import type { ReactNode } from 'react';
import { COURT } from '../engine/courtGeometry';
import { HEATMAP_MODES, type CellResult, type HeatmapMode } from '../engine/heatmapCalculator';
import type { CourtFormat } from '../engine/courtGeometry';
import { BACKHAND_LABEL, GRIP_LABEL, resolveShotModel, type ShotTypeId } from '../engine/shotModels';
import type { Profiles } from '../appTypes';
import { FOOTWORK_LABEL } from '../engine/shotModels';
import { Term } from './ui';
import { StatusBadge } from './StatusBadge';

interface Props {
  result: CellResult;
  source: 'hover' | 'pinned' | 'best';
  mode: HeatmapMode;
  shotType: ShotTypeId;
  profiles: Profiles;
  format: CourtFormat;
}

const pct = (p: number) => `${(p * 100).toFixed(p < 0.1 && p > 0 ? 1 : 0)}%`;
const m2 = (v: number) => `${v.toFixed(2)} m`;
const m1 = (v: number) => `${v.toFixed(1)} m`;

const SOURCE_LABEL = { hover: 'Hovering', pinned: 'Pinned target', best: 'Best target' } as const;

const TIPS = {
  reach: 'Reach ratio: distance they must run ÷ distance they can cover in the time available. Above 1 = they can\'t get there.',
  cone: 'Reply cone: the spread of replies the opponent can hit from where they meet your ball. You recover to its bisector.',
  redirect: 'Change of direction: angle between the incoming ball and your shot. Bigger changes add error, especially off pace.',
  error: 'How much bigger than normal your aiming error is here, from court position, footwork, contact height, pace and angle.',
  recovery: 'How comfortably you get back to the middle of their possible replies before their shot arrives.',
  wing: 'How comfortable the opponent is hitting on that side at that height, for their grip / backhand (100% = a forehand in their strike zone).',
};

export function CellInspector({ result, source, mode, shotType, profiles, format }: Props) {
  const { metrics: m, cell, score, status, components, explanation } = result;
  const modeLabel = HEATMAP_MODES.find((x) => x.id === mode)?.label;
  const model = resolveShotModel(shotType, profiles.hitter);
  const oppProfile = m.interceptBy === 1 ? profiles.opponent2 : profiles.opponent;
  const oppName = format === 'doubles' ? `Opp ${m.interceptBy + 1}` : 'Opponent';
  const wingDetail =
    m.opponentWing === 'forehand' ? GRIP_LABEL[oppProfile.forehandGrip] : BACKHAND_LABEL[oppProfile.backhand];

  return (
    <div className="flex flex-col gap-4" aria-live="polite">
      <header>
        <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
          {SOURCE_LABEL[source]} · row {cell.row + 1}, col {cell.col + 1}
        </div>
        <div className="mt-2 flex items-center justify-between gap-3">
          <StatusBadge status={status} size="lg" />
          <div className="text-right">
            <span className="font-mono text-3xl font-semibold text-white">{score}</span>
            <span className="text-sm text-slate-400"> / 100</span>
          </div>
        </div>
        <div className="mt-1 text-xs text-slate-400">
          {modeLabel} · {profiles.hitter.hand === 'left' ? 'Left-handed ' : ''}{model.label} · {m.directionLabel}, {m1(cell.center.y)} from net,{' '}
          {m1(COURT.halfLength - cell.center.y)} inside baseline
        </div>
      </header>

      <p className="rounded-lg border border-white/10 bg-white/[0.04] p-3 text-sm leading-relaxed text-slate-100">
        {explanation}
      </p>

      <Group title="Outcome probabilities">
        <OutcomeBar make={m.makeProb} net={m.pNet} wide={m.pWide} long={m.pLong} />
        <Row label="Make (lands in)" value={pct(m.makeProb)} strong />
        <Row label="Into the net" value={pct(m.pNet)} />
        <Row label="Wide" value={pct(m.pWide)} />
        <Row label="Long" value={pct(m.pLong)} />
        <Row label="Winner if in" value={pct(m.winnerProb)} />
        <Row label="Forced error if in" value={pct(m.forcedErrorProb)} />
        <Row label="Point-win probability" value={pct(m.pointWinProb)} strong />
      </Group>

      <Group title="Your contact">
        <Row label="Contact height" value={m2(m.contactHeightM)} />
        <Row label={<Term tip="How comfortable this stroke is for you at that contact height, given your grip / backhand.">Comfort at that height</Term>} value={pct(m.contactComfort)} />
        <Row label="Footwork" value={FOOTWORK_LABEL[m.footwork]} />
        <Row label="Incoming pace" value={`${Math.round(m.incomingSpeedKmh)} km/h`} />
      </Group>

      <Group title={`Score breakdown (${modeLabel} lens)`}>
        {components
          .filter((c) => c.weight > 0 || mode === 'expected-value' || (c.key === 'poach' && c.value < 1))
          .map((c) => (
            <div key={c.key} className="text-xs">
              <div className="flex justify-between text-slate-300">
                <span>
                  {c.label}
                  {c.weight > 0 && mode !== 'expected-value' && (
                    <span className="text-slate-500">
                      {c.key === 'wing' ? ` bonus +${c.weight.toFixed(2)}` : ` ×${c.weight.toFixed(2)}`}
                    </span>
                  )}
                </span>
                <span className="font-mono">{Math.round(c.value * 100)}</span>
              </div>
              <div className="mt-0.5 h-1.5 rounded-full bg-white/10">
                <div className="h-full rounded-full bg-sky-400" style={{ width: `${Math.round(c.value * 100)}%` }} />
              </div>
            </div>
          ))}
      </Group>

      <Group title="Angles" closed>
        <TrajectoryProfile m={m} />
        <Row
          label="Shot angle off the long axis"
          value={`${Math.abs(m.shotAngleDeg).toFixed(1)}° ${m.shotAngleDeg >= 0 ? 'right' : 'left'}`}
        />
        <Row label={<Term tip={TIPS.redirect}>Change of direction (Δ)</Term>} value={`${m.redirectDeg.toFixed(1)}°`} />
        <Row label="Launch angle" value={`${m.launchAngleDeg.toFixed(1)}° ${m.launchAngleDeg >= 0 ? 'up' : 'down'}`} />
        <Row label="Descent angle at bounce" value={`${m.descentAngleDeg.toFixed(1)}°`} />
        <Row label={<Term tip={TIPS.cone}>Their reply cone</Term>} value={`${m.replyConeDeg.toFixed(1)}°`} />
      </Group>

      <Group title="Geometry" closed>
        <Row label="Net clearance" value={`${m2(m.netClearanceM)} over ${m2(m.netHeightAtCrossingM)} tape`} />
        <Row label="Ball height at net" value={m2(m.trajectoryHeightAtNetM)} />
        <Row label="Shot distance" value={m1(m.shotDistanceM)} />
        <Row label="Sideline margin" value={m2(m.sidelineMarginM)} />
        <Row label="Baseline margin" value={m2(m.baselineMarginM)} />
        <Row label="Played pace" value={`${Math.round(m.paceKmh)} km/h (${pct(m.paceFraction)} of normal)`} />
        <Row label={<Term tip={TIPS.error}>Error multiplier</Term>} value={`${m.errorMultiplier.toFixed(2)}×`} />
        {model.wing && (
          <Row
            label="Swing path"
            value={m.swingPull > 0.2 ? 'pulled (natural)' : m.swingPull < -0.2 ? 'pushed / inside-out' : 'neutral'}
          />
        )}
        <Row label="Bounce height" value={m2(m.bounceHeightM)} />
        <Row label="Flight time" value={`${m.flightTimeS.toFixed(2)} s`} />
      </Group>

      <Group title="Opponent & recovery">
        <Row
          label="Best interception"
          value={m.interceptKind === 'volley' ? `volley at ${m.interceptHeightM.toFixed(2)} m` : 'after the bounce'}
        />
        <Row
          label={`${oppName} plays it on`}
          value={`${m.interceptKind === 'volley' ? `${m.opponentWing} volley` : `${wingDetail.toLowerCase()} ${m.opponentWing}`} (${oppProfile.hand === 'left' ? 'LH' : 'RH'})`}
        />
        <Row label="Their contact height" value={m2(m.opponentContactHeightM)} />
        <Row label={<Term tip={TIPS.wing}>Their comfort on that wing</Term>} value={pct(m.wingStrength)} />
        <Row label="Opponent run to ball" value={m1(m.opponentRunM)} />
        <Row label="Time available" value={`${m.opponentTimeS.toFixed(2)} s`} />
        <Row label={<Term tip={TIPS.reach}>How stretched they are</Term>} value={m.reachRatio.toFixed(2)} />
        <Row label="Your recovery distance" value={m1(m.recoveryDistM)} />
        <Row label={<Term tip={TIPS.recovery}>Recovery safety</Term>} value={pct(m.recoverySafety)} />
      </Group>
    </div>
  );
}

function Group({ title, children, closed }: { title: string; children: ReactNode; closed?: boolean }) {
  return (
    <details open={!closed} className="group">
      <summary className="mb-1.5 cursor-pointer list-none text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400 hover:text-slate-200">
        <span className="mr-1 inline-block transition-transform group-open:rotate-90">▸</span>
        {title}
      </summary>
      <div className="space-y-1">{children}</div>
    </details>
  );
}

function Row({ label, value, strong }: { label: ReactNode; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-3 text-xs">
      <span className="text-slate-400">{label}</span>
      <span className={`text-right font-mono ${strong ? 'font-semibold text-white' : 'text-slate-200'}`}>{value}</span>
    </div>
  );
}

/** One 100% bar: in / net / wide / long, with a 2px gap between segments. */
function OutcomeBar({ make, net, wide, long }: { make: number; net: number; wide: number; long: number }) {
  const segs = [
    { k: 'In', v: make, c: '#338ced' },
    { k: 'Net', v: net, c: '#8b8b8b' },
    { k: 'Wide', v: wide, c: '#c2c2c2' },
    { k: 'Long', v: long, c: '#5c5c5c' },
  ];
  return (
    <div className="mb-1">
      <div className="flex h-2.5 gap-[2px] overflow-hidden rounded-full" role="img"
        aria-label={segs.map((s) => `${s.k} ${pct(s.v)}`).join(', ')}>
        {segs.filter((s) => s.v > 0.004).map((s) => (
          <div key={s.k} style={{ width: `${s.v * 100}%`, background: s.c }} title={`${s.k} ${pct(s.v)}`} />
        ))}
      </div>
      <div className="mt-1 flex gap-3 text-[10px] text-slate-400">
        {segs.map((s) => (
          <span key={s.k} className="inline-flex items-center gap-1">
            <span className="inline-block size-2 rounded-sm" style={{ background: s.c }} />
            {s.k}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Side view of the ball's flight: contact → net → bounce, with launch/descent angles. */
function TrajectoryProfile({ m }: { m: CellResult['metrics'] }) {
  const { h0, slope, k, distance: D, netDistance: n } = m.trajectory;
  const W = 300;
  const H = 118;
  const pad = { l: 8, r: 8, t: 14, b: 18 };
  const apexS = slope > 0 ? slope / (2 * k) : 0;
  const apexH = slope > 0 ? h0 + (slope * slope) / (4 * k) : h0;
  const maxH = Math.max(2, apexH, m.netHeightAtCrossingM) * 1.15;
  const X = (s: number) => pad.l + (s / D) * (W - pad.l - pad.r);
  const Y = (h: number) => H - pad.b - (h / maxH) * (H - pad.t - pad.b);
  const hAt = (s: number) => h0 + slope * s - k * s * s;
  const pts = Array.from({ length: 41 }, (_, i) => (D * i) / 40).map((s) => `${X(s).toFixed(1)},${Y(hAt(s)).toFixed(1)}`);
  // Vertical px-per-metre over horizontal px-per-metre.
  const exaggeration = (H - pad.t - pad.b) / maxH / ((W - pad.l - pad.r) / D);

  return (
    <figure className="mb-1.5">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-lg bg-black/25" role="img"
        aria-label={`Side view: launch ${m.launchAngleDeg.toFixed(1)} degrees, ${m.netClearanceM.toFixed(2)} metres over the net, descent ${m.descentAngleDeg.toFixed(1)} degrees`}>
        <line x1={pad.l} x2={W - pad.r} y1={Y(0)} y2={Y(0)} stroke="#475569" strokeWidth={1} />
        {/* Net */}
        <line x1={X(n)} x2={X(n)} y1={Y(0)} y2={Y(m.netHeightAtCrossingM)} stroke="#e2e8f0" strokeWidth={2} />
        {/* Clearance bracket */}
        <line x1={X(n)} x2={X(n)} y1={Y(m.netHeightAtCrossingM)} y2={Y(m.trajectoryHeightAtNetM)}
          stroke="#fde047" strokeWidth={1} strokeDasharray="2 2" />
        <text x={X(n) + 4} y={(Y(m.netHeightAtCrossingM) + Y(m.trajectoryHeightAtNetM)) / 2 + 3} fontSize={9} fill="#fef08a" fontFamily="ui-monospace, monospace">
          +{m.netClearanceM.toFixed(2)} m
        </text>
        {/* Flight */}
        <polyline points={pts.join(' ')} fill="none" stroke="#fde047" strokeWidth={1.75} />
        {slope > 0 && apexS < D && <circle cx={X(apexS)} cy={Y(apexH)} r={1.8} fill="#fde047" />}
        <circle cx={X(0)} cy={Y(h0)} r={3} fill="#d9f99d" />
        <circle cx={X(D)} cy={Y(0)} r={3} fill="#fde047" />
        <text x={pad.l} y={10} fontSize={9} fill="#d9f99d" fontFamily="ui-monospace, monospace">
          launch {m.launchAngleDeg.toFixed(1)}°
        </text>
        <text x={W - pad.r} y={10} fontSize={9} fill="#fef08a" textAnchor="end" fontFamily="ui-monospace, monospace">
          descent {m.descentAngleDeg.toFixed(1)}°
        </text>
        <text x={pad.l} y={H - 5} fontSize={8.5} fill="#94a3b8">you</text>
        <text x={X(n)} y={H - 5} fontSize={8.5} fill="#94a3b8" textAnchor="middle">net</text>
        <text x={W - pad.r} y={H - 5} fontSize={8.5} fill="#94a3b8" textAnchor="end">bounce · {D.toFixed(1)} m</text>
      </svg>
      <figcaption className="mt-0.5 text-[10px] text-slate-500">
        Side view · height exaggerated {exaggeration.toFixed(1)}× (angles quoted are true angles)
      </figcaption>
    </figure>
  );
}
