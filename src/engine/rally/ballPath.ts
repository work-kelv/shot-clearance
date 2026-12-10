/**
 * The incoming ball as a path you can see and move to: through the air, the bounce, then the
 * post-bounce flight (rising → peak → falling) until it bounces a second time.
 *
 * Where you stand along that path decides how you play it: whether you get there in time, which wing,
 * at what height (on the rise / at the peak / late), and your footwork.
 */
import { PLACEMENT_BOUNDS, add, distance, normalize, scale, sub, type Vec2 } from '../courtGeometry';
import { PHYSICS } from '../heatmapCalculator';
import { clamp } from '../mathUtils';
import { rotate } from '../perspective';
import { contactComfort, nearWing, resolveShotModel, type Footwork, type PlayerProfile, type SpinKind, type Wing } from '../shotModels';

export type PathStage = 'air' | 'rising' | 'peak' | 'falling';

export interface PathPoint {
  p: Vec2;
  /** Height above the court (m). */
  h: number;
  /** Seconds since the opponent struck it. */
  t: number;
  stage: PathStage;
}

export interface BallPath {
  from: Vec2;
  bounce: Vec2;
  points: PathPoint[];
  bounceIndex: number;
  peakIndex: number;
  speedKmh: number;
  spin: SpinKind;
  bounceHeightM: number;
}

export function buildPath(o: {
  from: Vec2;
  bounce: Vec2;
  /** Side-view parabola before the bounce: h(s) = h0 + slope·s − k·s². */
  h0: number;
  slope: number;
  k: number;
  /** Average horizontal speed in flight (m/s). */
  speedMs: number;
  postSpeedFactor: number;
  bounceHeightM: number;
  /** Distance after the bounce to the top of the bounce (m). */
  peakDistM: number;
  spin: SpinKind;
  speedKmh: number;
}): BallPath {
  const D = distance(o.from, o.bounce);
  const dir = normalize(sub(o.bounce, o.from));
  const points: PathPoint[] = [];
  const AIR = 20;
  for (let i = 0; i <= AIR; i++) {
    const s = (D * i) / AIR;
    points.push({ p: add(o.from, scale(dir, s)), h: Math.max(0, o.h0 + o.slope * s - o.k * s * s), t: s / o.speedMs, stage: 'air' });
  }
  const bounceIndex = points.length - 1;
  points[bounceIndex]!.h = 0;
  const sp = Math.max(1.2, o.peakDistM);
  const post = o.speedMs * o.postSpeedFactor;
  const L = 2 * sp;
  const POST = 18;
  for (let j = 1; j <= POST; j++) {
    const s = (L * j) / POST;
    const h = Math.max(0, o.bounceHeightM * (1 - ((s - sp) / sp) ** 2));
    const stage: PathStage = Math.abs(s - sp) <= sp * 0.25 ? 'peak' : s < sp ? 'rising' : 'falling';
    points.push({ p: add(o.bounce, scale(dir, s)), h, t: D / o.speedMs + s / post, stage });
  }
  const peakIndex = bounceIndex + POST / 2; // the peak sits halfway between the two bounces
  return { from: o.from, bounce: o.bounce, points, bounceIndex, peakIndex, speedKmh: o.speedKmh, spin: o.spin, bounceHeightM: o.bounceHeightM };
}

/** Can a near-half player hit the ball at this path point? */
export function isPlayable(pt: PathPoint, mustBounce = false): boolean {
  if (pt.p.y > -0.3) return false; // still on their side / at the net
  const b = PLACEMENT_BOUNDS.hitter;
  if (pt.p.x < b.minX || pt.p.x > b.maxX || pt.p.y < b.minY) return false;
  if (pt.stage === 'air') return !mustBounce && pt.h >= 0.35 && pt.h <= 2.3;
  return pt.h >= 0.25;
}

/** How a player arrives at the ball, from how far / which way they had to run. */
export function footworkFrom(reachRatio: number, from: Vec2, contact: Vec2, towardNet: 1 | -1): Footwork {
  const forward = (contact.y - from.y) * towardNet;
  if (reachRatio > 0.75 && Math.abs(contact.x - from.x) > 1.5) return 'stretched';
  if (forward > 1.5 && reachRatio > 0.3) return 'moving-forward';
  if (forward < -1.2 && reachRatio > 0.3) return 'backpedaling';
  if (reachRatio > 0.85) return 'stretched';
  return 'set';
}

export interface PositionPreview {
  body: Vec2;
  contact: Vec2;
  index: number;
  heightM: number;
  timeS: number;
  runM: number;
  /** Run needed ÷ run possible in the time. > 1 = you don't get there. */
  ratio: number;
  /** Distance from your body to the ball at contact (ideal ≈ 0.5–1 m). */
  gapM: number;
  reachable: boolean;
  wing: Wing;
  footwork: Footwork;
  stage: PathStage;
  volleying: boolean;
  /** Why it isn't reachable, if it isn't. */
  problem?: string;
}

const REACH_M = 1.35;
const ANTICIPATION_M = 0.25;

/** What happens if you go to `body` (starting from `start`) to play this ball. */
/** `mustBounce`: a serve has to bounce before you can play it. */
export function previewPosition(
  path: BallPath,
  start: Vec2,
  body: Vec2,
  profile: PlayerProfile,
  mustBounce = false,
): PositionPreview | null {
  let best = -1;
  let bestD = Infinity;
  path.points.forEach((pt, i) => {
    if (!isPlayable(pt, mustBounce)) return;
    const d = distance(pt.p, body);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  if (best < 0) return null;
  const pt = path.points[best]!;
  const runM = distance(start, body);
  const timeS = pt.t;
  // Split-step and reading the ball: a returner reacts faster to a serve, and the first step is free.
  const reaction = mustBounce ? 0.22 : 0.3;
  const ratio = Math.max(0, runM - ANTICIPATION_M) / (PHYSICS.hitterSpeedMs * Math.max(0.15, timeS - reaction));
  const gapM = bestD;
  let footwork = footworkFrom(ratio, start, body, 1);
  if (gapM > 1.0) footwork = 'stretched';
  else if (gapM < 0.3) footwork = 'jammed';
  const reachable = ratio <= 1.1 && gapM <= REACH_M;
  return {
    body,
    contact: pt.p,
    index: best,
    heightM: pt.h,
    timeS,
    runM,
    ratio,
    gapM,
    reachable,
    wing: nearWing(profile, body, pt.p),
    footwork,
    stage: pt.stage,
    volleying: pt.stage === 'air',
    problem: reachable ? undefined : gapM > REACH_M ? 'Too far from the ball to reach it' : "You can't get there in time",
  };
}

/** A good place to play the ball: reachable, comfortable height for the wing, not jammed or stretched. */
export function hintPosition(path: BallPath, start: Vec2, profile: PlayerProfile, mustBounce = false, stage?: PathStage): Vec2 {
  const dir = normalize(sub(path.bounce, path.from));
  const perp: Vec2 = { x: -dir.y, y: dir.x };
  let best: { body: Vec2; score: number } | null = null;
  path.points.forEach((pt) => {
    if (!isPlayable(pt) || pt.stage === 'air' || (stage && pt.stage !== stage)) return;
    for (const side of [1, -1]) {
      const body = add(pt.p, scale(perp, 0.7 * side));
      const pv = previewPosition(path, start, body, profile, mustBounce);
      if (!pv || pv.index !== path.points.indexOf(pt) || (stage && pv.stage !== stage)) continue;
      const score = positionScore(pv, profile);
      if (!best || score > best.score) best = { body, score };
    }
  });
  const b = PLACEMENT_BOUNDS.hitter;
  const pick = best ? (best as { body: Vec2 }).body : start;
  return { x: clamp(pick.x, b.minX, b.maxX), y: clamp(pick.y, b.minY, b.maxY) };
}

/** Quick stances: step in and take it on the rise, hold and take it at the top, or back off and let it drop. */
export type Stance = 'step-in' | 'hold' | 'let-drop';
export const STANCE_STAGE: Record<Stance, PathStage> = { 'step-in': 'rising', hold: 'peak', 'let-drop': 'falling' };
export const STANCE_LABEL: Record<Stance, string> = { 'step-in': 'Step in', hold: 'Hold', 'let-drop': 'Let it drop' };

export function stancePositions(path: BallPath, start: Vec2, profile: PlayerProfile, mustBounce = false) {
  return (Object.keys(STANCE_STAGE) as Stance[]).map((stance) => {
    const body = hintPosition(path, start, profile, mustBounce, STANCE_STAGE[stance]);
    const preview = previewPosition(path, start, body, profile, mustBounce);
    const ok = !!preview && preview.reachable && preview.stage === STANCE_STAGE[stance];
    return { stance, body, preview, ok };
  });
}

/** The same flight seen from the other end (court rotated 180°), so a far-half player can use the near-half helpers. */
export function rotatePath(path: BallPath): BallPath {
  return { ...path, from: rotate(path.from), bounce: rotate(path.bounce), points: path.points.map((pt) => ({ ...pt, p: rotate(pt.p) })) };
}

export type Grade = 'great' | 'good' | 'ok' | 'poor';

/** How good a place to meet the ball is: comfortable height for the wing, time to set up, not late, little running. */
export function positionScore(pv: PositionPreview, profile: PlayerProfile): number {
  const model = resolveShotModel(pv.wing === 'forehand' ? 'forehand' : 'backhand', profile);
  const comfort = contactComfort(model, profile, pv.heightM);
  return (
    comfort +
    (pv.wing === 'forehand' ? 0.04 : 0) -
    0.8 * Math.max(0, pv.ratio - 0.55) -
    (pv.reachable ? 0 : 9) -
    (pv.stage === 'falling' ? 0.12 : 0) -
    (pv.footwork === 'jammed' ? 0.15 : pv.footwork === 'stretched' ? 0.1 : 0) -
    0.02 * pv.runM
  );
}

export interface PositionGrade {
  grade: Grade;
  chosen: Vec2;
  best: Vec2;
  /** What you got, and what the best spot would have given. */
  mine: PositionPreview | null;
  bestPreview: PositionPreview | null;
}

/** Grade where you chose to meet the ball against the best spot available. */
export function gradePosition(path: BallPath, start: Vec2, body: Vec2, profile: PlayerProfile, mustBounce = false): PositionGrade {
  const best = hintPosition(path, start, profile, mustBounce);
  const mine = previewPosition(path, start, body, profile, mustBounce);
  const bestPreview = previewPosition(path, start, best, profile, mustBounce);
  let grade: Grade = 'poor';
  if (bestPreview && !bestPreview.reachable) {
    // Nobody gets this one: judge only whether you went the right way.
    const d = distance(body, best);
    grade = d <= 0.6 ? 'great' : d <= 1.5 ? 'good' : 'ok';
  } else if (mine && mine.reachable && bestPreview) {
    const gap = positionScore(bestPreview, profile) - positionScore(mine, profile);
    grade = gap <= 0.06 ? 'great' : gap <= 0.15 ? 'good' : gap <= 0.3 ? 'ok' : 'poor';
  }
  return { grade, chosen: body, best, mine, bestPreview };
}

/** Recovery: metres from the best spot you could actually have reached. */
export function gradeRecovery(offByM: number): Grade {
  return offByM <= 0.4 ? 'great' : offByM <= 0.9 ? 'good' : offByM <= 1.6 ? 'ok' : 'poor';
}
