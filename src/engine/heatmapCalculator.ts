/**
 * Pure scoring engine: for every target cell on the opponent's half, estimate make
 * probability from trajectory geometry, then score it for the selected heatmap mode.
 *
 * Model outline (all per target cell T, hitter H, opponent O):
 *  1. Trajectory: parabola under spin-adjusted gravity from contact height h0 to T.
 *     Height at the net n metres out of D:  h(n) = h0·(1 − n/D) + k·n·(D − n),  k = g_eff / 2v².
 *     If the stroke's normal pace can't clear the net with its usual margin, pace is reduced
 *     (down to the stroke's minimum) — short/angled targets cost pace and touch.
 *  2. Make probability = P(clears net) · P(inside sidelines) · P(not long), each a Gaussian
 *     error model whose spreads grow with distance, change of direction, court position and touch.
 *  3. Opponents: the most reachable interception by any opponent — after the bounce, or (for an
 *     opponent at the net) out of the air while the ball is at volleying height → reach ratio
 *     (distance needed ÷ distance coverable). > 1 means nobody likely gets there.
 *  4. Hitter recovery: distance to the bisector of the replies you must cover — the whole reply
 *     cone in singles, your side of it in doubles (your partner covers the other side).
 *  5. Opponent's wing: which side (forehand/backhand, from their handedness) and at what height they
 *     meet the ball; a weaker wing / awkward height adds forced errors and pressure.
 *  6. Mode scores blend these into 0–100.
 */
import {
  COURT,
  DIRECTION_LABEL,
  add,
  angleBetween,
  baselineMargin,
  bisectorPoint,
  buildTargetGrid,
  classifyDirection,
  distance,
  netCrossing,
  netHeightAt,
  normalize,
  redirectAngleDeg,
  replyExtremePoints,
  scale,
  sidelineMargin,
  sub,
  halfWidthFor,
  type CourtFormat,
  type ShotDirection,
  type TargetCell,
  type Vec2,
} from './courtGeometry';
import { clamp, normalCdf, probWithin, sigmoid, toDeg, toRad } from './mathUtils';
import {
  FOOTWORK_EFFECT,
  contactComfort,
  positionErrorMultiplier,
  receivingWing,
  resolveShotModel,
  swingPathEffect,
  touchErrorMultiplier,
  wingStrength,
  NO_TRAITS,
  traitPenalty,
  type ReceiverTraits,
  type Footwork,
  type IncomingBall,
  type PlayerProfile,
  type ShotModel,
  type ShotTypeId,
  type Wing,
} from './shotModels';
import { explainCell } from './tacticalExplainer';

export type HeatmapMode = 'high-percentage' | 'aggressive' | 'expected-value';
export type ClearanceStatus = 'cleared' | 'caution' | 'denied';

/** Three lenses on the same shot: how safe, how likely to win the point, how much damage. */
export const HEATMAP_MODES: { id: HeatmapMode; label: string; blurb: string }[] = [
  {
    id: 'high-percentage',
    label: 'Safe',
    blurb: 'Keep the rally going: big net and line margins, deep, easy to recover from.',
  },
  {
    id: 'expected-value',
    label: 'Balanced',
    blurb: 'Best chance to win the point overall: risk of missing weighed against the pressure it creates.',
  },
  {
    id: 'aggressive',
    label: 'Attack',
    blurb: 'Hurt them: pull them wide, open the court and go for winners — accepts more misses.',
  },
];

/** Physical / human assumptions for an intermediate rally. */
export const PHYSICS = {
  gravity: 9.81,
  /** Average horizontal speed over the flight as a fraction of racquet speed (air drag). */
  dragSpeedFactor: 0.8,
  opponentSpeedMs: 4.6,
  opponentReactionS: 0.35,
  /** Racquet reach: the opponent need not put their body on the ball. */
  opponentReachM: 1.1,
  hitterSpeedMs: 4.4,
  hitterFollowThroughS: 0.3,
  /** Average speed of the opponent's reply (m/s). */
  replySpeedMs: 19,
} as const;

export interface ScenarioInput {
  format: CourtFormat;
  hitter: Vec2;
  /** Your doubles partner (ignored in singles). */
  partner: Vec2;
  /** One opponent in singles, two in doubles. */
  opponents: Vec2[];
  shotType: ShotTypeId;
  mode: HeatmapMode;
  /** Your hand, forehand grip and backhand style (shapes your forehand / backhand models). */
  hitterProfile: PlayerProfile;
  /** One per opponent, same order as `opponents`. */
  opponentProfiles: PlayerProfile[];
  /** The ball you are about to hit (sets contact height and pace stress). Omit for a neutral ball. */
  incoming?: IncomingBall;
  /** How you arrived at the ball. Default: set. */
  footwork?: Footwork;
  /** The receiver's habits (movement speed, disliked balls). Default: none. */
  opponentTraits?: ReceiverTraits;
}

export interface CellMetrics {
  makeProb: number;
  pNet: number;
  pWide: number;
  pLong: number;
  netCrossing: Vec2;
  netHeightAtCrossingM: number;
  trajectoryHeightAtNetM: number;
  netClearanceM: number;
  shotDistanceM: number;
  sidelineMarginM: number;
  baselineMarginM: number;
  direction: ShotDirection;
  directionLabel: string;
  redirectDeg: number;
  paceKmh: number;
  paceFraction: number;
  errorMultiplier: number;
  flightTimeS: number;
  interceptPoint: Vec2;
  /** Which opponent (index into input.opponents) gets to the ball most easily. */
  interceptBy: number;
  /** 'volley' = taken out of the air by an opponent at the net. */
  interceptKind: 'bounce' | 'volley';
  interceptHeightM: number;
  /** 0–1: how comfortably a net opponent can volley it (poach threat). */
  poachThreat: number;
  /** Opponent whose shot you are answering (sets the change of direction). */
  incomingFrom: Vec2;
  opponentRunM: number;
  opponentTimeS: number;
  reachRatio: number;
  winnerProb: number;
  forcedErrorProb: number;
  recoverySpot: Vec2;
  recoveryDistM: number;
  recoverySafety: number;
  depthFactor: number;
  attackability: number;
  pressure: number;
  pointWinProb: number;
  // ── Your contact ──
  contactHeightM: number;
  /** 0.45–1: how comfortable this stroke is for you at that contact height. */
  contactComfort: number;
  footwork: Footwork;
  incomingSpeedKmh: number;
  // ── Strokes ──
  /** Swing path: + = pulled across your body (natural), − = pushed (e.g. inside-out). */
  swingPull: number;
  /** Peak height of the ball after the bounce (m) — where a baseliner usually meets it. */
  bounceHeightM: number;
  /** Wing the intercepting opponent plays it on, and the height they meet it at. */
  opponentWing: Wing;
  opponentContactHeightM: number;
  /** 0.45–1: how comfortable that wing is at that height for their grip / backhand. */
  wingStrength: number;
  // ── Angles ──
  /** Horizontal shot angle off the court's long axis (°, + = to the hitter's right). */
  shotAngleDeg: number;
  /** Vertical launch angle at contact (°, + = upward). */
  launchAngleDeg: number;
  /** Descent angle at the bounce (°, below horizontal). */
  descentAngleDeg: number;
  /** Side-view trajectory: h(s) = h0 + slope·s − k·s², s ∈ [0, distance]. */
  trajectory: { h0: number; slope: number; k: number; distance: number; netDistance: number };
  /** Opponent's reply cone: from the intercept point to the two extreme replies. */
  replyExtremes: [Vec2, Vec2];
  replyConeDeg: number;
}

export interface ScoreComponent {
  key: string;
  label: string;
  value: number; // 0–1
  weight: number;
}

export interface CellResult {
  cell: TargetCell;
  score: number;
  status: ClearanceStatus;
  metrics: CellMetrics;
  components: ScoreComponent[];
  explanation: string;
}

export interface HeatmapResult {
  input: ScenarioInput;
  cells: CellResult[];
  best: CellResult;
  byId: Map<string, CellResult>;
}

const GRIDS: Record<CourtFormat, TargetCell[]> = {
  singles: buildTargetGrid('singles'),
  doubles: buildTargetGrid('doubles'),
};

// ── Trajectory ────────────────────────────────────────────────────────────────
interface Trajectory {
  speedMs: number;
  heightAtNet: number;
  /** Effective (spin-adjusted) gravity. */
  g: number;
}

function heightAtNet(h0: number, n: number, D: number, g: number, v: number): number {
  return h0 * (1 - n / D) + (g / (2 * v * v)) * n * (D - n);
}

/** Pick the played pace: nominal if it clears with the normal margin, else slower (not below min). */
function solveTrajectory(model: ShotModel, n: number, D: number, netH: number, h0: number, paceScale: number): Trajectory {
  const g = PHYSICS.gravity * model.gravityFactor;
  const vNom = (model.nominalSpeedKmh / 3.6) * PHYSICS.dragSpeedFactor * paceScale;
  const vMin = (model.minSpeedKmh / 3.6) * PHYSICS.dragSpeedFactor;
  const required = netH + model.minNetClearanceM;
  const hNom = heightAtNet(h0, n, D, g, vNom);
  if (hNom >= required) return { speedMs: vNom, heightAtNet: hNom, g };
  const denom = 2 * (required - h0 * (1 - n / D));
  const vReq = denom > 0 ? Math.sqrt((g * n * (D - n)) / denom) : vNom;
  const v = clamp(vReq, vMin, vNom);
  return { speedMs: v, heightAtNet: heightAtNet(h0, n, D, g, v), g };
}

// ── Opponent interception ─────────────────────────────────────────────────────
interface Intercept {
  point: Vec2;
  runM: number;
  timeS: number;
  ratio: number;
  by: number;
  kind: 'bounce' | 'volley';
  heightM: number;
}

/** Volleying window: lower is a half-volley/dig, higher needs an overhead (or the lob beats them). */
const VOLLEY_MIN_H = 0.3;
const VOLLEY_MAX_H = 2.5;
/** Opponents closer to the net than this are treated as net players who can volley. */
const NET_PLAYER_MAX_Y = COURT.serviceLineDepth + 1;

function reachRatio(p: Vec2, who: Vec2, time: number, speedFactor = 1) {
  const run = Math.max(0, distance(p, who) - PHYSICS.opponentReachM);
  return { run, ratio: run / (PHYSICS.opponentSpeedMs * speedFactor * Math.max(time, 0.15)) };
}

function bestIntercept(
  model: ShotModel,
  hitter: Vec2,
  target: Vec2,
  dir: Vec2,
  flight: { timeS: number; speedMs: number; h0: number; slope: number; k: number; netDistance: number; distance: number },
  opponents: Vec2[],
  speedFactor = 1,
): Intercept {
  const postSpeed = flight.speedMs * model.postBounceSpeedFactor;
  const maxTravel = model.postBounceTravelM * 1.8;
  let best: Intercept | null = null;
  const consider = (c: Intercept) => {
    if (!best || c.ratio < best.ratio) best = c;
  };
  opponents.forEach((o, by) => {
    // After the bounce. The ball must rise to a playable height first: ≥ 0.8 m of travel.
    for (let i = 0; i <= 10; i++) {
      const s = 0.8 + ((maxTravel - 0.8) * i) / 10;
      const p = add(target, scale(dir, s));
      const time = flight.timeS + s / postSpeed - PHYSICS.opponentReactionS;
      const { run, ratio } = reachRatio(p, o, time, speedFactor);
      consider({ point: p, runM: run, timeS: Math.max(time, 0), ratio, by, kind: 'bounce', heightM: 0.9 });
    }
    // Out of the air, for a net player.
    if (o.y <= NET_PLAYER_MAX_Y) {
      const start = flight.netDistance + 0.3;
      for (let i = 0; i <= 14; i++) {
        const s = start + ((flight.distance - start) * i) / 14;
        const h = flight.h0 + flight.slope * s - flight.k * s * s;
        if (h < VOLLEY_MIN_H || h > VOLLEY_MAX_H) continue;
        const p = add(hitter, scale(dir, s));
        const time = s / flight.speedMs - PHYSICS.opponentReactionS;
        const { run, ratio } = reachRatio(p, o, time, speedFactor);
        consider({ point: p, runM: run, timeS: Math.max(time, 0), ratio, by, kind: 'volley', heightM: h });
      }
    }
  });
  return best!;
}

// ── Per-cell evaluation ───────────────────────────────────────────────────────
export function evaluateCell(cell: TargetCell, input: ScenarioInput): CellResult {
  const { format, hitter, partner, shotType, mode } = input;
  const opponents = format === 'singles' ? input.opponents.slice(0, 1) : input.opponents;
  const halfWidth = halfWidthFor(format);
  // You are answering the deepest opponent's shot.
  const incomingFrom = opponents.reduce((a, b) => (b.y > a.y ? b : a));
  const model = resolveShotModel(shotType, input.hitterProfile);
  const T = cell.center;

  const D = distance(hitter, T);
  const crossing = netCrossing(hitter, T) ?? { x: T.x, y: 0 };
  const n = distance(hitter, crossing);
  const netH = netHeightAt(crossing.x, format);

  // What you're hitting: contact height, comfort at that height, incoming pace, footwork.
  const footwork = input.footwork ?? 'set';
  const fw = FOOTWORK_EFFECT[footwork];
  const h0 = clamp(input.incoming?.heightM ?? model.contactHeightM, 0.35, 2.2);
  const comfort = input.incoming ? contactComfort(model, input.hitterProfile, h0) : 1;
  const incomingSpeedKmh = input.incoming?.speedKmh ?? 90;
  const paceStress = clamp((incomingSpeedKmh - 90) / 60, 0, 1);

  const traj = solveTrajectory(model, n, D, netH, h0, fw.pace);
  const vNom = (model.nominalSpeedKmh / 3.6) * PHYSICS.dragSpeedFactor;
  const paceFraction = traj.speedMs / vNom;
  const clearance = traj.heightAtNet - netH;

  const redirectDeg = redirectAngleDeg(hitter, incomingFrom, T);
  const posMult = positionErrorMultiplier(model, hitter);
  const touchMult = touchErrorMultiplier(model, paceFraction);
  // Changing direction is harder off a fast ball and when off balance (e.g. down the line when stretched).
  const redirectMult = 1 + model.redirectSensitivity * fw.redirect * (1 + paceStress) * (redirectDeg / 20);
  const shotAngleDeg = toDeg(Math.atan2(T.x - hitter.x, T.y - hitter.y));
  const swing = swingPathEffect(model, input.hitterProfile, shotAngleDeg);
  // Short AND wide targets need the ball to dip hard across the court: extra spin/touch, extra error.
  // (Volleys are exempt — angled volleys are their bread and butter.)
  const shortness = clamp((COURT.halfLength - T.y - 3) / 5);
  const wideness = clamp((Math.abs(T.x) - 1.5) / (halfWidth - 1.5));
  const angleMult = model.id === 'volley' ? 1 : 1 + 0.9 * shortness * wideness;
  const errorMultiplier =
    posMult * touchMult * angleMult * fw.error * (1 + 1.1 * (1 - comfort)) * (1 + 0.12 * paceStress);

  // Error spreads.
  const sigmaH = model.verticalErrorM * errorMultiplier * clamp(n / 12, 0.4, 1.6);
  const sigmaX = D * Math.tan(toRad(model.lateralErrorDeg)) * errorMultiplier * redirectMult * swing.mult;
  const sigmaD = model.depthErrorM * errorMultiplier * fw.depth * clamp(D / 20, 0.4, 1.6);

  const pClear = normalCdf(clearance / sigmaH);
  const pInLat = probWithin(T.x, sigmaX, -halfWidth, halfWidth);
  const pInDepth = normalCdf((COURT.halfLength - T.y) / sigmaD);
  const makeProb = pClear * pInLat * pInDepth;

  // Opponent.
  const dir = normalize(sub(T, hitter));
  const flightTimeS = D / traj.speedMs;
  // Side-view parabola h(s) = h0 + slope·s − k·s² (also used for volley interceptions).
  const k = traj.g / (2 * traj.speedMs * traj.speedMs);
  const slope = (k * D * D - h0) / D;
  const ic = bestIntercept(
    model,
    hitter,
    T,
    dir,
    { timeS: flightTimeS, speedMs: traj.speedMs, h0, slope, k, netDistance: n, distance: D },
    opponents,
    input.opponentTraits?.speedFactor ?? 1,
  );
  const interceptor = opponents[ic.by]!;
  const interceptorProfile = input.opponentProfiles[ic.by] ?? input.opponentProfiles[0]!;

  // Bounce height where a baseliner meets it: grows with the landing vertical speed; topspin kicks up,
  // slice skids low. Calibrated to club-level peaks (≈0.85 m flat, 1.3 m semi-western, 1.65 m western, 0.6 m slice).
  const vzLanding = traj.speedMs * (2 * k * D - slope);
  const spinKick = model.spin === 'backspin' ? 0.7 : model.spin === 'flat' ? 0.95 : 1 + 0.45 * (model.gravityFactor - 1);
  const bounceHeightM = clamp(0.3 + 0.085 * vzLanding * spinKick, 0.35, 2.0);
  const opponentContactHeightM = ic.kind === 'volley' ? ic.heightM : bounceHeightM;
  const opponentWing = receivingWing(interceptorProfile, interceptor, ic.point);
  const traits = input.opponentTraits ?? NO_TRAITS;
  const habitPenalty = traitPenalty(traits, opponentWing, opponentContactHeightM, ic.point.y);
  const strength = clamp(wingStrength(interceptorProfile, opponentWing, opponentContactHeightM, ic.kind) - habitPenalty, 0.35, 1);
  const weakness = 1 - strength;
  // A net player who can comfortably volley it turns the point against you.
  const poachThreat = ic.kind === 'volley' ? 1 - clamp(ic.ratio / 1.0) : 0;
  const punch = model.penetration * paceFraction;
  const winnerProb = clamp(sigmoid((ic.ratio - 1.08) / 0.09) * (0.55 + 0.4 * punch), 0, 0.95);
  const depthFactor = clamp((T.y - COURT.serviceLineDepth) / 4.6);
  const stress = clamp((ic.ratio - 0.5) / 0.5);
  const forcedErrorProb =
    (1 - winnerProb) *
    clamp(stress * (0.1 + 0.3 * punch) + depthFactor * 0.07 * model.penetration + weakness * (0.18 + 0.3 * stress), 0, 0.9);

  // Short, central, easily reached balls invite an attack.
  const angleFactor = clamp((Math.abs(T.x) - 2) / 2.1) * clamp((9 - T.y) / 6);
  const attackability = Math.max(
    poachThreat,
    (1 - depthFactor) *
      (1 - angleFactor) *
      (1 - clamp(ic.ratio / 0.8)) *
      (1 - 0.5 * (model.spin === 'backspin' ? 1 : 0)) *
      (1 - 0.8 * weakness),
  );
  const pressure = clamp(0.5 * clamp(ic.ratio) + 0.35 * depthFactor + 0.15 * punch + 0.3 * weakness);

  // Hitter recovery to the bisector of the replies you must cover.
  const atNet = model.recoveryY > -8;
  const replyExtremeY = atNet ? -COURT.serviceLineDepth : -COURT.halfLength;
  const replyExtremes = replyExtremePoints(replyExtremeY, format);
  let recoverySpot: Vec2;
  if (format === 'singles') {
    recoverySpot = bisectorPoint(ic.point, replyExtremes[0], replyExtremes[1], model.recoveryY, halfWidth);
  } else {
    // Doubles: split the reply cone at its bisector; you cover the side you stand on relative to your partner.
    const split = bisectorPoint(ic.point, replyExtremes[0], replyExtremes[1], replyExtremeY, halfWidth);
    const mySide = hitter.x >= partner.x ? replyExtremes[1] : replyExtremes[0];
    recoverySpot = bisectorPoint(ic.point, mySide, split, model.recoveryY, halfWidth);
  }
  const recoveryDistM = distance(hitter, recoverySpot);
  const replyTime = distance(ic.point, recoverySpot) / PHYSICS.replySpeedMs;
  // Time until the opponent's reply arrives: our flight + post-bounce (ic.timeS + reaction) + reply flight.
  const recoveryTime = Math.max(
    0.3,
    ic.timeS +
      PHYSICS.opponentReactionS +
      replyTime -
      PHYSICS.hitterFollowThroughS -
      (footwork === 'stretched' ? 0.25 : footwork === 'backpedaling' ? 0.15 : 0),
  );
  const recoveryRatio = recoveryDistM / (PHYSICS.hitterSpeedMs * recoveryTime);
  const recoverySafety = clamp(1.15 - recoveryRatio);

  // Point-win probability (EV).
  const rallyEdge = clamp(
    0.5 + 0.28 * (pressure - 0.45) + 0.14 * (recoverySafety - 0.6) - 0.2 * attackability - 0.15 * poachThreat,
    0.08,
    0.85,
  );
  const pointWinProb = makeProb * (winnerProb + forcedErrorProb + (1 - winnerProb - forcedErrorProb) * rallyEdge);

  // Angles.
  const launchAngleDeg = toDeg(Math.atan(slope));
  const descentAngleDeg = toDeg(Math.atan(2 * k * D - slope));
  const replyConeDeg = toDeg(angleBetween(sub(replyExtremes[0], ic.point), sub(replyExtremes[1], ic.point)));

  const metrics: CellMetrics = {
    makeProb,
    pNet: 1 - pClear,
    pWide: pClear * (1 - pInLat),
    pLong: pClear * pInLat * (1 - pInDepth),
    netCrossing: crossing,
    netHeightAtCrossingM: netH,
    trajectoryHeightAtNetM: traj.heightAtNet,
    netClearanceM: clearance,
    shotDistanceM: D,
    sidelineMarginM: sidelineMargin(T, format),
    baselineMarginM: baselineMargin(T),
    direction: classifyDirection(hitter, T),
    directionLabel: DIRECTION_LABEL[classifyDirection(hitter, T)],
    redirectDeg,
    paceKmh: (traj.speedMs / PHYSICS.dragSpeedFactor) * 3.6,
    paceFraction,
    errorMultiplier: errorMultiplier * redirectMult * swing.mult,
    flightTimeS,
    interceptPoint: ic.point,
    interceptBy: ic.by,
    interceptKind: ic.kind,
    interceptHeightM: ic.heightM,
    poachThreat,
    incomingFrom,
    opponentRunM: ic.runM,
    opponentTimeS: ic.timeS,
    reachRatio: ic.ratio,
    winnerProb,
    forcedErrorProb,
    recoverySpot,
    recoveryDistM,
    recoverySafety,
    depthFactor,
    attackability,
    pressure,
    pointWinProb,
    contactHeightM: h0,
    contactComfort: comfort,
    footwork,
    incomingSpeedKmh,
    swingPull: swing.pull,
    bounceHeightM,
    opponentWing,
    opponentContactHeightM,
    wingStrength: strength,
    shotAngleDeg,
    launchAngleDeg,
    descentAngleDeg,
    trajectory: { h0, slope, k, distance: D, netDistance: n },
    replyExtremes,
    replyConeDeg,
  };

  const components = scoreComponents(metrics, mode, interceptor, halfWidth);
  const score = Math.round(clamp(scoreFrom(components, metrics, mode), 0, 1) * 100);
  const status = statusFor(score, makeProb, mode);
  return {
    cell,
    score,
    status,
    metrics,
    components,
    explanation: explainCell({
      metrics,
      model,
      mode,
      status,
      score,
      format,
      cell,
      opponentProfile: interceptorProfile,
      habitNote: habitPenalty > 0.05 ? traits.note : undefined,
    }),
  };
}

// ── Mode scoring ──────────────────────────────────────────────────────────────
function scoreComponents(m: CellMetrics, mode: HeatmapMode, interceptor: Vec2, halfWidth: number): ScoreComponent[] {
  const clearanceScore = clamp((m.netClearanceM - 0.1) / 1.1);
  const marginScore = 0.6 * clamp(m.sidelineMarginM / 1.6) + 0.4 * clamp(m.baselineMarginM / 1.8);
  // Mostly raw depth: a deep ball hit back at the opponent is still a high-percentage rally ball.
  const depthQuality = 0.75 * m.depthFactor + 0.25 * (1 - m.attackability);
  const openCourt = clamp(m.reachRatio / 1.1);
  const angleStress = clamp(
    Math.abs(m.interceptPoint.x - interceptor.x) / 6 + Math.max(0, Math.abs(m.interceptPoint.x) - halfWidth) / 3,
  );
  const upside = clamp((m.winnerProb + m.forcedErrorProb) / 0.8);
  // The weaker-wing term is a bonus on top of weights that sum to 1 (a comfortable forehand costs nothing).
  // Shown in every mode; applied as a penalty multiplier in High % / Aggressive (EV handles it via rally edge).
  const avoidNet: ScoreComponent = { key: 'poach', label: 'Away from the net player', value: 1 - m.poachThreat, weight: 0 };
  const wingLabel = `Their ${m.opponentWing} at ${m.opponentContactHeightM.toFixed(1)} m`;
  const wingValue = clamp((1 - m.wingStrength) / 0.35);

  switch (mode) {
    case 'high-percentage':
      return [
        { key: 'make', label: 'Make probability', value: m.makeProb, weight: 0.4 },
        { key: 'clearance', label: 'Net clearance', value: clearanceScore, weight: 0.12 },
        { key: 'margin', label: 'Court margin', value: marginScore, weight: 0.15 },
        { key: 'recovery', label: 'Recovery safety', value: m.recoverySafety, weight: 0.13 },
        { key: 'depth', label: 'Depth', value: depthQuality, weight: 0.2 },
        { key: 'wing', label: wingLabel, value: wingValue, weight: 0.08 },
        avoidNet,
      ];
    case 'aggressive':
      return [
        { key: 'open', label: 'Open-court distance', value: openCourt, weight: 0.3 },
        { key: 'angle', label: 'Angle stress', value: angleStress, weight: 0.2 },
        { key: 'upside', label: 'Winner / forced-error upside', value: upside, weight: 0.3 },
        { key: 'make', label: 'Make probability', value: m.makeProb, weight: 0.2 },
        { key: 'wing', label: wingLabel, value: wingValue, weight: 0.08 },
        avoidNet,
      ];
    case 'expected-value':
      return [
        { key: 'make', label: 'Make probability', value: m.makeProb, weight: 0 },
        { key: 'upside', label: 'Winner + forced error', value: clamp(m.winnerProb + m.forcedErrorProb), weight: 0 },
        { key: 'pressure', label: 'Positional pressure', value: m.pressure, weight: 0 },
        { key: 'recovery', label: 'Recovery safety', value: m.recoverySafety, weight: 0 },
        { key: 'wing', label: wingLabel, value: wingValue, weight: 0 },
        avoidNet,
        { key: 'pointWin', label: 'Point-win probability', value: m.pointWinProb, weight: 1 },
      ];
  }
}

function scoreFrom(components: ScoreComponent[], m: CellMetrics, mode: HeatmapMode): number {
  const weighted = components.reduce((sum, c) => sum + c.value * c.weight, 0);
  switch (mode) {
    case 'high-percentage':
      // A miss is never "high percentage": scale by make probability beyond its weight.
      return weighted * (0.35 + 0.65 * m.makeProb) * (1 - 0.5 * m.poachThreat);
    case 'aggressive':
      // Aggression still needs the ball in: soft gate below ~55 % make.
      return weighted * clamp(m.makeProb / 0.55) * (1 - 0.6 * m.poachThreat);
    case 'expected-value':
      // Point-win prob typically spans ~0.1–0.85; map 0.15 → 0 and 0.85 → 100.
      return (m.pointWinProb - 0.15) / 0.7;
  }
}

export const STATUS_THRESHOLDS: Record<HeatmapMode, { cleared: number; denied: number; minMakeCleared: number; minMake: number }> = {
  'high-percentage': { cleared: 65, denied: 40, minMakeCleared: 0.75, minMake: 0.5 },
  aggressive: { cleared: 60, denied: 35, minMakeCleared: 0.55, minMake: 0.35 },
  'expected-value': { cleared: 62, denied: 40, minMakeCleared: 0.6, minMake: 0.4 },
};

function statusFor(score: number, makeProb: number, mode: HeatmapMode): ClearanceStatus {
  const t = STATUS_THRESHOLDS[mode];
  if (score < t.denied || makeProb < t.minMake) return 'denied';
  if (score >= t.cleared && makeProb >= t.minMakeCleared) return 'cleared';
  return 'caution';
}

// ── Whole grid ────────────────────────────────────────────────────────────────
export function computeHeatmap(input: ScenarioInput): HeatmapResult {
  const cells = GRIDS[input.format].map((cell) => evaluateCell(cell, input));
  let best = cells[0]!;
  for (const c of cells) if (c.score > best.score) best = c;
  return { input, cells, best, byId: new Map(cells.map((c) => [c.cell.id, c])) };
}

