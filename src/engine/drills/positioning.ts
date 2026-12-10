/**
 * Positioning trainer: where to stand as the opponent strikes.
 * Lateral: on the bisector of their two most dangerous replies (Wardlaw / Cochet): the angle they can
 * hit into is split evenly, so the furthest ball is the same distance either way.
 * Depth: step in against low slice and soft second serves, step back against heavy topspin, kick and
 * big first serves.
 */
import { COURT, bisectorPoint, distance, type Vec2 } from '../courtGeometry';
import { serveTarget, type ServeSide } from '../rally/serve';
import { isServe, type DrillGrade, type DrillScenario } from './scenarios';

export type PositioningMode = 'return' | 'recovery';

export interface Threat {
  label: string;
  from: Vec2;
  to: Vec2;
}

/** The opponent's two most dangerous replies: wide and T serves, or line and crosscourt. */
export function threats(s: DrillScenario): [Threat, Threat] {
  const o = s.incoming.origin;
  if (isServe(s) && s.serveSide) {
    const side: ServeSide = s.serveSide;
    const ready = { x: side === 'deuce' ? 2.6 : -2.6, y: -12.6 };
    return [
      { label: 'wide serve', from: o, to: serveTarget('wide', side, ready) },
      { label: 'T serve', from: o, to: serveTarget('t', side, ready) },
    ];
  }
  const passing = s.volley === true;
  const deep = passing ? -9.0 : -10.4;
  if (Math.abs(o.x) < 1) {
    return [
      { label: 'to your right', from: o, to: { x: 3.4, y: deep } },
      { label: 'to your left', from: o, to: { x: -3.4, y: deep } },
    ];
  }
  // Crosscourt goes to the opposite side; from a wide position it can be sharper and shorter.
  const cc = o.x > 0 ? -1 : 1;
  // From wide, or from inside the court, they can angle it sharper and shorter.
  const wide = Math.abs(o.x) > 3 || o.y < 10;
  return [
    { label: passing ? 'crosscourt pass' : 'crosscourt', from: o, to: { x: cc * 3.5, y: wide && !passing ? -8.8 : deep } },
    { label: passing ? 'line pass' : 'down the line', from: o, to: { x: -cc * 3.4, y: deep } },
  ];
}

export interface DepthRule {
  y: number;
  /** Plain-English reason. */
  why: string;
  move: 'step in' | 'hold' | 'step back';
}

/** Ideal distance from the net (world y, negative) for the ball they are about to hit. */
export function idealDepth(s: DrillScenario): DepthRule {
  const i = s.incoming;
  const baseline = -COURT.halfLength;
  if (s.volley) return { y: -2.8, why: 'At the net: close enough to cut off angles, far enough to cover the lob.', move: 'hold' };
  if (i.shotType === '1st-serve')
    return i.paceKmh >= 175
      ? { y: baseline - 1.6, why: 'Big first serve: step back about 1.5 m to buy reaction time.', move: 'step back' }
      : { y: baseline - 1.1, why: 'First serve: a metre behind the baseline gives you time to react.', move: 'step back' };
  if (i.shotType === '2nd-serve')
    return i.bounceHeight === 'high'
      ? { y: baseline - 1.2, why: 'Kick serve: step back and let it drop into your strike zone.', move: 'step back' }
      : { y: baseline + 0.5, why: 'Soft second serve: step inside the baseline and take time away.', move: 'step in' };
  if (i.origin.y > COURT.halfLength + 1.4 && i.bounceHeight !== 'high')
    return { y: baseline + 0.5, why: 'They are hitting from far behind their baseline: the ball takes longer and lands shorter. Hold a step inside.', move: 'step in' };
  if (i.shotType === 'slice') return { y: baseline + 0.6, why: 'Slice stays low and dies: step in to meet it before it drops.', move: 'step in' };
  if (i.bounceHeight === 'high') return { y: baseline - 1.4, why: 'Heavy topspin kicks high: step back so you meet it as it comes down.', move: 'step back' };
  if (i.shotType === 'flat' && i.paceKmh >= 110) return { y: baseline - 1.0, why: 'Flat pace: a deeper start buys the extra time to reach it.', move: 'step back' };
  if (i.landingSpot.y > -8.5) return { y: baseline + 0.6, why: 'A short ball is coming: hold a step inside the baseline, ready to move in.', move: 'step in' };
  return { y: baseline - 0.4, why: 'Neutral rally ball: just behind the baseline.', move: 'hold' };
}

export interface PositioningAnswer {
  threats: [Threat, Threat];
  depth: DepthRule;
  optimal: Vec2;
  /** Two points along the bisector, from the opponent toward and past the optimal spot. */
  bisector: [Vec2, Vec2];
}

export function positioningAnswer(s: DrillScenario): PositioningAnswer {
  const t = threats(s);
  const depth = idealDepth(s);
  const optimal = bisectorPoint(t[0].from, t[0].to, t[1].to, depth.y, COURT.halfSinglesWidth + 1.5);
  const o = t[0].from;
  const dir = { x: optimal.x - o.x, y: optimal.y - o.y };
  const len = Math.hypot(dir.x, dir.y) || 1;
  const past = { x: optimal.x + (dir.x / len) * 2.2, y: optimal.y + (dir.y / len) * 2.2 };
  return { threats: t, depth, optimal, bisector: [o, past] };
}

export interface PositioningResult {
  grade: DrillGrade;
  answer: PositioningAnswer;
  /** Signed lateral miss (m, + = you stood to the right of the bisector). */
  lateralM: number;
  /** Signed depth miss (m, + = you stood closer to the net than ideal). */
  depthM: number;
  offM: number;
  summary: string;
}

/** Thresholds (m): Go inside both, Risky inside the outer pair. */
export const POSITION_TOL = { goLat: 0.5, goDepth: 0.7, riskyLat: 1.2, riskyDepth: 1.5 };

export function gradePositioning(s: DrillScenario, pick: Vec2): PositioningResult {
  const answer = positioningAnswer(s);
  const o = answer.threats[0].from;
  const opt = answer.optimal;
  // Lateral miss: distance from the bisector line, measured at your depth.
  const t = (pick.y - o.y) / (opt.y - o.y || -1);
  const xOnLine = o.x + (opt.x - o.x) * t;
  const lateralM = pick.x - xOnLine;
  const depthM = pick.y - opt.y;
  const lat = Math.abs(lateralM);
  const dep = Math.abs(depthM);
  const grade: DrillGrade =
    lat <= POSITION_TOL.goLat && dep <= POSITION_TOL.goDepth
      ? 'go'
      : lat <= POSITION_TOL.riskyLat && dep <= POSITION_TOL.riskyDepth
        ? 'risky'
        : 'avoid';
  const parts: string[] = [];
  if (lat > POSITION_TOL.goLat)
    parts.push(`${lat.toFixed(1)} m too far ${lateralM > 0 ? 'right' : 'left'}: the ${openThreat(answer, lateralM).label} is open`);
  if (dep > POSITION_TOL.goDepth) parts.push(`${dep.toFixed(1)} m too ${depthM > 0 ? 'close' : 'deep'} (${answer.depth.move === 'hold' ? 'hold the baseline' : answer.depth.move})`);
  const summary = parts.length ? `${cap(parts.join('; '))}.` : 'Right on the bisector at a good depth.';
  return { grade, answer, lateralM, depthM, offM: distance(pick, opt), summary };
}

/** The threat you left open: the one on the side away from where you drifted. */
function openThreat(a: PositioningAnswer, lateralM: number): Threat {
  const [t0, t1] = a.threats;
  const [left, right] = t0.to.x < t1.to.x ? [t0, t1] : [t1, t0];
  return lateralM > 0 ? left : right;
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
