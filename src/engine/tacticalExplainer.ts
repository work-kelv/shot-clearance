/**
 * Turns a cell's metrics into a concise 1–2 sentence tactical explanation.
 * Each candidate statement carries a weight; the strongest one or two win.
 */
import type { CourtFormat, TargetCell } from './courtGeometry';
import type { CellMetrics, ClearanceStatus, HeatmapMode } from './heatmapCalculator';
import { BACKHAND_LABEL, GRIP_LABEL, type PlayerProfile, type ShotModel } from './shotModels';

interface Statement {
  text: string;
  weight: number;
  tone: 'pro' | 'con';
}

const pct = (p: number) => `${Math.round(p * 100)}%`;
const m1 = (v: number) => `${v.toFixed(1)} m`;
const m2 = (v: number) => `${v.toFixed(2)} m`;

export interface ExplainInput {
  metrics: CellMetrics;
  model: ShotModel;
  mode: HeatmapMode;
  status: ClearanceStatus;
  score: number;
  format: CourtFormat;
  cell: TargetCell;
  /** Profile of the opponent who plays this ball. */
  opponentProfile: PlayerProfile;
  /** The receiver's style weakness this ball exploits, if any. */
  habitNote?: string;
}

function heightWord(h: number): string {
  if (h < 0.6) return 'knee height';
  if (h < 1.05) return 'waist height';
  if (h < 1.4) return 'chest height';
  return 'shoulder height';
}

/** "one-handed backhand" / "western forehand" */
function wingName(p: PlayerProfile, wing: 'forehand' | 'backhand'): string {
  return wing === 'forehand'
    ? `${GRIP_LABEL[p.forehandGrip].toLowerCase()} forehand`
    : `${BACKHAND_LABEL[p.backhand].toLowerCase()} backhand`;
}

export function explainCell({ metrics: m, model, mode, status, format, cell, opponentProfile, habitNote }: ExplainInput): string {
  const cons: Statement[] = [];
  const pros: Statement[] = [];
  const shot = model.shortLabel;

  // ── Risks ───────────────────────────────────────────────────────────────
  if (m.pNet > 0.1) {
    cons.push({
      tone: 'con',
      weight: m.pNet * 1.2,
      text:
        m.paceFraction < 0.92
          ? `To land this short the ${shot} must slow to ${Math.round(m.paceKmh)} km/h and still crosses only ${m2(m.netClearanceM)} over a ${m2(m.netHeightAtCrossingM)} tape, so about ${pct(m.pNet)} find the net.`
          : `The path crosses only ${m2(m.netClearanceM)} above a ${m2(m.netHeightAtCrossingM)} tape, so about ${pct(m.pNet)} of attempts find the net.`,
    });
  }
  if (m.pWide > 0.1) {
    const redirect = m.redirectDeg > 20 ? ` while changing direction ${Math.round(m.redirectDeg)}°` : '';
    cons.push({
      tone: 'con',
      weight: m.pWide * 1.1,
      text: `With ${m1(Math.max(0, m.sidelineMarginM))} of sideline margin over a ${m1(m.shotDistanceM)} shot${redirect}, normal aiming error sends about ${pct(m.pWide)} wide.`,
    });
  }
  if (m.pLong > 0.1) {
    cons.push({
      tone: 'con',
      weight: m.pLong * 1.1,
      text: `Only ${m1(m.baselineMarginM)} inside the baseline, so depth error carries about ${pct(m.pLong)} long.`,
    });
  }
  // (A poachable ball is explained by the net-player statement below instead.)
  const shortBall = m.baselineMarginM > 4.5;
  if (m.poachThreat < 0.25 && (shortBall ? m.attackability > 0.45 : m.attackability > 0.6)) {
    cons.push({
      tone: 'con',
      weight: m.attackability * (mode === 'aggressive' ? 0.35 : 0.55),
      text:
        shortBall
          ? `It sits short (${m1(m.baselineMarginM)} off the baseline) where the opponent reaches it easily, giving them a ball to attack.`
          : `It goes almost straight to the opponent (${m1(m.opponentRunM)} to move), giving them a comfortable ball to attack.`,
    });
  }
  if (m.recoverySafety < 0.4) {
    cons.push({
      tone: 'con',
      weight: (0.4 - m.recoverySafety) * (mode === 'high-percentage' ? 1.2 : 0.7),
      text: `You'd need ${m1(m.recoveryDistM)} to get back to the bisector of their reply, so the open court is exposed if it comes back.`,
    });
  }
  if (m.errorMultiplier > 1.5) {
    cons.push({
      tone: 'con',
      weight: 0.12 + (m.errorMultiplier - 1.5) * 0.15,
      text: `From this court position and angle, the ${shot} carries about ${m.errorMultiplier.toFixed(1)}× its normal error.`,
    });
  }
  if (m.swingPull < -0.6 && model.wing) {
    cons.push({
      tone: 'con',
      weight: 0.13,
      text: `This ${shot} is pushed against your natural swing path (inside-out), which adds about ${Math.round(-m.swingPull * 14)}% aiming error.`,
    });
  }
  if (m.reachRatio < 0.35 && mode === 'aggressive') {
    cons.push({
      tone: 'con',
      weight: 0.3,
      text: `The opponent covers it with ${m1(m.opponentRunM)} of movement, so there is little winner upside.`,
    });
  }

  if (m.poachThreat > 0.25) {
    const who = format === 'doubles' ? 'The opposing net player' : 'Your opponent at the net';
    cons.push({
      tone: 'con',
      weight: 0.3 + m.poachThreat * 0.9,
      text: `${who} can take this out of the air: it passes within reach at ${m2(m.interceptHeightM)} height, ${m.opponentTimeS.toFixed(2)} s after you hit.`,
    });
  }

  // ── Strengths ───────────────────────────────────────────────────────────
  const weakness = 1 - m.wingStrength;
  if (weakness >= 0.12 && m.poachThreat < 0.25) {
    const where = m.interceptKind === 'volley' ? 'on the volley' : `at ${heightWord(m.opponentContactHeightM)} (${m2(m.opponentContactHeightM)})`;
    const hand = opponentProfile.hand === 'left' ? 'left-hander\'s ' : '';
    pros.push({
      tone: 'pro',
      weight: 0.25 + weakness * 1.3,
      text: habitNote
        ? `It plays on their style: this opponent ${habitNote}, and the ${wingName(opponentProfile, m.opponentWing)} meets it ${where} (${pct(m.wingStrength)} of their best).`
        : `It makes the ${hand}${wingName(opponentProfile, m.opponentWing)} play ${where}, a weak zone for that stroke (${pct(m.wingStrength)} of their best).`,
    });
  }
  if (format === 'doubles' && cell.alley && m.reachRatio > 0.8 && m.makeProb > 0.6) {
    pros.push({
      tone: 'pro',
      weight: 0.5 + (mode === 'high-percentage' ? 0 : 0.3),
      text: `Into the alley, the extra ${m1(1.37)} of doubles width stretches the nearest opponent to the outside of the court.`,
    });
  }
  if (m.reachRatio > 0.85) {
    const opp = format === 'doubles' ? 'Neither opponent can comfortably reach it: the nearest' : 'The opponent';
    pros.push({
      tone: 'pro',
      weight: 0.4 + Math.min(m.reachRatio, 1.5) * (mode === 'high-percentage' ? 0.15 : 0.35),
      text: `${opp} must cover ${m1(m.opponentRunM)} in ${m.opponentTimeS.toFixed(2)} s to play it, giving about a ${pct(m.winnerProb + m.forcedErrorProb)} chance of a winner or forced error.`,
    });
  }
  if (m.makeProb > 0.8 && (m.direction === 'crosscourt' || m.direction === 'middle')) {
    pros.push({
      tone: 'pro',
      weight: 0.45 + (mode === 'high-percentage' ? 0.35 : 0.05),
      text:
        m.direction === 'crosscourt'
          ? `Crosscourt over the lower part of the net (${m2(m.netHeightAtCrossingM)}) with ${m2(m.netClearanceM)} clearance and ${m1(m.shotDistanceM)} of court to work with gives a ${pct(m.makeProb)} make rate.`
          : `Through the middle over the lowest net (${m2(m.netHeightAtCrossingM)}) with ${m1(m.sidelineMarginM)} of sideline margin gives a ${pct(m.makeProb)} make rate.`,
    });
  } else if (m.makeProb > 0.82) {
    pros.push({
      tone: 'pro',
      weight: 0.45 + (mode === 'high-percentage' ? 0.25 : 0),
      text: `${pct(m.makeProb)} make probability with ${m2(m.netClearanceM)} net clearance, ${m1(m.sidelineMarginM)} sideline and ${m1(m.baselineMarginM)} baseline margin.`,
    });
  }
  if (m.depthFactor > 0.75 && m.baselineMarginM > 0.9 && m.pLong < 0.15) {
    pros.push({
      tone: 'pro',
      weight: 0.38,
      text: `It lands deep (${m1(m.baselineMarginM)} inside the baseline), which pushes the opponent back while keeping a safe margin.`,
    });
  }
  if (m.recoverySafety > 0.75) {
    pros.push({
      tone: 'pro',
      weight: mode === 'high-percentage' ? 0.36 : 0.2,
      text: `Recovery is easy: ${m1(m.recoveryDistM)} back to the bisector of their best reply.`,
    });
  }
  if (mode === 'expected-value') {
    pros.push({
      tone: 'pro',
      weight: m.pointWinProb > 0.5 ? 0.5 : 0.1,
      text: `Estimated point-win probability is ${pct(m.pointWinProb)} (${pct(m.makeProb)} in × ${pct(m.winnerProb + m.forcedErrorProb)} immediate payoff plus rally edge).`,
    });
  }

  pros.sort((a, b) => b.weight - a.weight);
  cons.sort((a, b) => b.weight - a.weight);
  const [p1, p2] = pros;
  const [c1, c2] = cons;

  const pick = (): Statement[] => {
    if (status === 'denied') return [c1 ?? fallbackCon(m), c2 ?? p1].filter(Boolean) as Statement[];
    if (status === 'cleared') return [p1 ?? fallbackPro(m), c1 && c1.weight > 0.15 ? c1 : p2].filter(Boolean) as Statement[];
    // Caution: the upside and the catch.
    return [p1 ?? fallbackPro(m), c1 ?? p2].filter(Boolean) as Statement[];
  };

  return pick()
    .map((s, i) => (i === 1 && s.tone === 'con' ? `Risk: ${s.text}` : s.text))
    .join(' ');
}

function fallbackCon(m: CellMetrics): Statement {
  return {
    tone: 'con',
    weight: 0,
    text: `Only ${pct(m.makeProb)} of attempts land in, and there's not enough opponent pressure to justify the risk.`,
  };
}

function fallbackPro(m: CellMetrics): Statement {
  return {
    tone: 'pro',
    weight: 0,
    text: `A ${pct(m.makeProb)} make rate with ${m2(m.netClearanceM)} net clearance keeps this a reliable rally ball.`,
  };
}
