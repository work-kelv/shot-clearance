/**
 * Turn-based rally (Play mode, singles). Pure functions: each step takes a state and returns the next.
 *
 *   ready ──start──► (opponent serves) ──► position ──► decide ──you hit──► recover ──► (opponent hits) ──► position …
 *                                    └──────── fault / miss / unreachable / winner / forced error ──► over
 *
 * Every incoming ball is a visible path (air → bounce → rising → peak → falling). In 'position' you
 * choose where to meet it, which decides reach, wing, contact height and footwork.
 *
 * Outcomes are rolled with a seeded RNG from the same probabilities the heatmap shows, so the game
 * never disagrees with the analysis. The opponent uses the same engine from the far side (court rotated).
 */
import { COURT, PLACEMENT_BOUNDS, clampToBounds, distance, type Vec2 } from '../courtGeometry';
import { buildPath, footworkFrom, gradePosition, gradeRecovery, hintPosition, previewPosition, rotatePath, type BallPath, type Grade, type PathStage, type PositionGrade } from './ballPath';
import type { Who } from './scoring';
import { HEATMAP_MODES, PHYSICS, type CellResult, type ClearanceStatus, type HeatmapMode, type HeatmapResult, type ScenarioInput } from '../heatmapCalculator';
import { ARCHETYPES, type Archetype } from './archetypes';
import { cellsInZone, nearZoneAt, zoneValues, type ZoneGridId } from '../drills/zones';
import { clamp, lerp } from '../mathUtils';
import { rotate, worldPoints } from '../perspective';
import {
  SERVE_TYPE_LABEL,
  chooseServeType,
  faultLanding,
  receiverReady,
  serveInProb,
  serveSpec,
  serveTarget,
  serverPosition,
  serviceBox,
  sideForPoint,
  YOUR_SERVE,
  classifyServe,
  farServiceBox,
  yourServeInProb,
  type YourServeStyle,
  type ServeSide,
  type ServeSpec,
} from './serve';
import { bestOption, evaluateOptions, type ShotOption } from '../recommend';
import {
  FOOTWORK_EFFECT,
  INCOMING_PRESETS,
  courtZone,
  legalShots,
  nearWing,
  resolveShotModel,
  type Footwork,
  type IncomingBall,
  type PlayerProfile,
  type ReceiverTraits,
  type ShotTypeId,
  type Wing,
} from '../shotModels';

// ── Settings ─────────────────────────────────────────────────────────────────
export type Difficulty = 'club' | 'strong' | 'coach';

export const DIFFICULTY: Record<
  Difficulty,
  { label: string; blurb: string; temperature: number; recoveryAccuracy: number; recoveryNoiseM: number }
> = {
  club: { label: 'Club', blurb: 'Picks decent targets, sometimes loose; recovers roughly.', temperature: 9, recoveryAccuracy: 0.7, recoveryNoiseM: 0.7 },
  strong: { label: 'Strong club', blurb: 'Usually finds good targets and recovers well.', temperature: 5, recoveryAccuracy: 0.85, recoveryNoiseM: 0.4 },
  coach: { label: 'Coach', blurb: 'Near-optimal targets and recovery.', temperature: 2.5, recoveryAccuracy: 0.95, recoveryNoiseM: 0.2 },
};

/**
 * Play-mode tuning. The heatmap's winner / forced-error estimates are "how much does this hurt"
 * scores; in a played rally club players chase down and dig out more balls than that, so the dice
 * are scaled down and outright winners need a ball that is clearly out of reach.
 */
export const PLAY_TUNING = {
  unreachableRatio: 1.15,
  winnerRollScale: 0.45,
  winnerMinRatio: 0.85,
  forcedErrorScale: 0.55,
  forcedErrorMinRatio: 0.7,
};

/** Lens used to grade your decisions: chance of winning the point. */
export const GRADING_LENS: HeatmapMode = 'expected-value';

// ── State ────────────────────────────────────────────────────────────────────
export type Outcome = 'in' | 'net' | 'wide' | 'long';
/** How the point ended. */
export type EndKind = 'ace' | 'winner' | 'forced-error' | 'unforced-error' | 'double-fault' | 'unreachable' | 'limit';
export type StartKind = 'serve' | 'rally';
export type { Grade, PositionGrade };

export interface PlayShot {
  by: 'you' | 'opp';
  from: Vec2;
  shot: ShotTypeId | 'serve';
  shotLabel: string;
  target: Vec2;
  cellId: string;
  outcome: Outcome;
  landing: Vec2;
  footwork: Footwork;
  contactHeightM: number;
  makeProb: number;
  pointWinProb: number;
  directionLabel: string;
  explanation: string;
  /** Your shots: the engine's best option for the same ball, and how your choice compared. */
  best?: { shot: ShotTypeId; shotLabel: string; target: Vec2; cellId: string; pointWinProb: number; directionLabel: string; status: ClearanceStatus };
  /** Go / Risky / Avoid for the target you picked (grading lens). */
  status?: ClearanceStatus;
  /** Your shots: the ball and opponent position you hit against, to review the decision later. */
  ctx?: { ball: BallToPlay; opp: Vec2 };
  grade?: Grade;
  /** Your shots: where you recovered to versus the recommended spot. */
  recovery?: { chosen: Vec2; recommended: Vec2; offByM: number; grade: Grade; radiusM: number };
  /** Their shots: how well you positioned to meet this ball. */
  positioning?: PositionGrade;
  /** Opponent shots: the full flight (air, bounce, post-bounce). */
  path?: BallPath;
  /** A serve that missed the box. */
  fault?: boolean;
  /** Your shots: where the opponent met the ball after it bounced. */
  continuation?: Vec2;
  /** Zone game: the zone this shot was aimed at, named from your side of the net. */
  zone?: string;
}

/** The ball a player is about to hit. */
export interface BallToPlay {
  contact: Vec2;
  incoming: IncomingBall;
  footwork: Footwork;
  wing: Wing;
  volleying: boolean;
  /** Where on its flight you take it (rising / peak / falling / volley). */
  stage?: PathStage;
}

export type Phase = 'ready' | 'serve' | 'position' | 'decide' | 'recover' | 'over';

/** The ball coming at you, while you choose where to meet it. */
export interface IncomingFlight {
  path: BallPath;
  label: string;
  serve: boolean;
  /** Chance it still rushes you into an error when you're under pressure. */
  forcedErrorProb: number;
}

export interface RallyState {
  phase: Phase;
  /** Which box the serve goes to this point. */
  side: ServeSide;
  /** Who serves this point. */
  server: Who;
  /** Your service: the first serve was a fault. */
  secondServe: boolean;
  /** Serve, or a neutral rally ball from their baseline. */
  start: StartKind;
  archetype: Archetype;
  /** Zone game: the opponent aims at zones of this grid (and lands somewhere inside). */
  oppZoneGrid?: ZoneGridId;
  seed: number;
  rng: number;
  difficulty: Difficulty;
  youProfile: PlayerProfile;
  oppProfile: PlayerProfile;
  you: Vec2;
  opp: Vec2;
  /** The opponent's ball in flight ('position', and kept for drawing in 'decide' / 'over'). */
  incoming: IncomingFlight | null;
  /** Your ball in 'decide'. */
  ball: BallToPlay | null;
  /** The opponent's next ball (known once you've hit). */
  oppBall: BallToPlay | null;
  /** 'recover': where you start, how far you can get before they hit, and the recommended spot. */
  recover: { from: Vec2; radiusM: number; recommended: Vec2 } | null;
  shots: PlayShot[];
  result: { winner: 'you' | 'opp'; kind: EndKind; reason: string } | null;
}

const MAX_SHOTS = 40;

/** Rally start: both players near their baselines. */
const RALLY_YOU: Vec2 = { x: 0.4, y: -12.3 };
const RALLY_OPP: Vec2 = { x: -0.4, y: 12.3 };

export function newPoint(opts: {
  seed: number;
  difficulty: Difficulty;
  youProfile: PlayerProfile;
  oppProfile: PlayerProfile;
  /** 0-based point number: even = deuce court, odd = ad court. */
  pointIndex?: number;
  /** Overrides pointIndex (from the match score). */
  side?: ServeSide;
  server?: Who;
  you?: Vec2;
  start?: StartKind;
  archetype?: Archetype;
  oppZoneGrid?: ZoneGridId;
}): RallyState {
  const side = opts.side ?? sideForPoint(opts.pointIndex ?? 0);
  const start = opts.start ?? 'serve';
  const server: Who = opts.server ?? 'opp';
  const youServe = start === 'serve' && server === 'you';
  return {
    phase: youServe ? 'serve' : 'ready',
    side,
    server,
    secondServe: false,
    start,
    archetype: opts.archetype ?? 'all-court',
    oppZoneGrid: opts.oppZoneGrid,
    seed: opts.seed,
    rng: opts.seed >>> 0 || 1,
    difficulty: opts.difficulty,
    youProfile: opts.youProfile,
    oppProfile: opts.oppProfile,
    you: youServe ? rotate(serverPosition(side)) : (opts.you ?? (start === 'serve' ? receiverReady(side) : RALLY_YOU)),
    opp: youServe ? rotate(receiverReady(side)) : start === 'serve' ? serverPosition(side) : RALLY_OPP,
    incoming: null,
    ball: null,
    oppBall: null,
    recover: null,
    shots: [],
    result: null,
  };
}

// ── RNG (mulberry32) ─────────────────────────────────────────────────────────
function makeRng(seed: number) {
  let a = seed >>> 0;
  return {
    next(): number {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    get state() {
      return a;
    },
  };
}
type Rng = ReturnType<typeof makeRng>;

// ── Shared helpers ───────────────────────────────────────────────────────────
function scenario(
  hitter: Vec2,
  receiver: Vec2,
  hitterProfile: PlayerProfile,
  receiverProfile: PlayerProfile,
  ball: BallToPlay,
  mode: HeatmapMode,
  receiverTraits?: ReceiverTraits,
): Omit<ScenarioInput, 'shotType'> {
  return {
    format: 'singles',
    hitter,
    partner: { x: 0, y: -3 },
    opponents: [receiver],
    mode,
    hitterProfile,
    opponentProfiles: [receiverProfile],
    incoming: ball.incoming,
    footwork: ball.footwork,
    opponentTraits: receiverTraits,
  };
}

/** Shots available for a ball, given the hitter's distance to the net in their own frame. */
export function shotsFor(ball: BallToPlay, hitterFrameY: number): ShotTypeId[] {
  return legalShots(hitterFrameY, ball.wing, ball.volleying);
}

/** Your options for the current ball (UI hints and grading use this). */
export function yourOptions(state: RallyState, mode: HeatmapMode): ShotOption[] {
  if (!state.ball) return [];
  return evaluateOptions(
    scenario(state.ball.contact, state.opp, state.youProfile, state.oppProfile, state.ball, mode, ARCHETYPES[state.archetype].traits),
    shotsFor(state.ball, state.ball.contact.y),
  );
}

export { footworkFrom };

/** The same target with its miss chance multiplied by `k` (the net / wide / long split keeps its shape). */
function scaleMiss(r: CellResult, k: number): CellResult {
  if (k === 1) return r;
  const { pNet, pWide, pLong } = r.metrics;
  const miss = pNet + pWide + pLong;
  const f = miss > 1e-6 ? Math.min(0.95, miss * k) / miss : 1;
  return { ...r, metrics: { ...r.metrics, pNet: pNet * f, pWide: pWide * f, pLong: pLong * f } };
}

/** A side-view parabola from height `h0` that lands `D` metres away after peaking at `peak` metres. */
function arcThrough(h0: number, D: number, peak: number): { slope: number; k: number } {
  const top = Math.max(peak, h0 + 0.5);
  const peakOf = (k: number) => {
    const slope = (k * D * D - h0) / D;
    return h0 + (slope * slope) / (4 * k);
  };
  // Peak height falls as k falls; bisect on k.
  let lo = 1e-4;
  let hi = 2;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (peakOf(mid) > top) hi = mid;
    else lo = mid;
  }
  const k = (lo + hi) / 2;
  return { k, slope: (k * D * D - h0) / D };
}

function rollOutcome(rng: Rng, r: CellResult): Outcome {
  const u = rng.next();
  const { pNet, pWide, pLong } = r.metrics;
  if (u < pNet) return 'net';
  if (u < pNet + pWide) return 'wide';
  if (u < pNet + pWide + pLong) return 'long';
  return 'in';
}

/** Where a ball visibly ends up (hitter frame), for drawing. */
function landingPoint(rng: Rng, r: CellResult, outcome: Outcome): Vec2 {
  const t = r.cell.center;
  const jitter = () => (rng.next() - 0.5) * 0.4;
  switch (outcome) {
    case 'in':
      return { x: t.x + jitter(), y: t.y + jitter() };
    case 'net':
      return { x: r.metrics.netCrossing.x, y: 0.05 };
    case 'wide':
      return { x: Math.sign(t.x || 1) * (COURT.halfSinglesWidth + 0.3 + rng.next() * 0.6), y: t.y };
    case 'long':
      return { x: t.x, y: COURT.halfLength + 0.3 + rng.next() * 0.8 };
  }
}

/** Sample a cell: softmax over scores. Lower temperature = closer to the best. */
function pickCell(rng: Rng, cells: CellResult[], temperature: number): CellResult {
  const max = Math.max(...cells.map((c) => c.score));
  const weights = cells.map((c) => Math.exp((c.score - max) / temperature));
  const total = weights.reduce((a, b) => a + b, 0);
  let u = rng.next() * total;
  for (let i = 0; i < cells.length; i++) {
    u -= weights[i]!;
    if (u <= 0) return cells[i]!;
  }
  return cells[cells.length - 1]!;
}

function isWinner(rng: Rng, m: CellResult['metrics']): boolean {
  if (m.reachRatio > PLAY_TUNING.unreachableRatio) return true;
  return m.reachRatio > PLAY_TUNING.winnerMinRatio && rng.next() < m.winnerProb * PLAY_TUNING.winnerRollScale;
}

/** Serve flight: from the toss height down into the box, then the bounce. */
function servePath(from: Vec2, bounce: Vec2, spec: ServeSpec): BallPath {
  const D = distance(from, bounce);
  const v = (spec.speedKmh / 3.6) * 0.85;
  const k = (PHYSICS.gravity * spec.gravityFactor) / (2 * v * v);
  const h0 = spec.contactHeightM;
  return buildPath({
    from,
    bounce,
    h0,
    slope: (k * D * D - h0) / D,
    k,
    speedMs: v,
    postSpeedFactor: spec.postSpeedFactor,
    bounceHeightM: spec.bounceHeightM,
    peakDistM: spec.peakDistM,
    spin: spec.spin,
    speedKmh: spec.speedKmh,
  });
}

function isForcedError(rng: Rng, m: CellResult['metrics']): boolean {
  return m.reachRatio > PLAY_TUNING.forcedErrorMinRatio && rng.next() < m.forcedErrorProb * PLAY_TUNING.forcedErrorScale;
}

const outcomeText: Record<Exclude<Outcome, 'in'>, string> = { net: 'into the net', wide: 'wide', long: 'long' };

/** Where the server drifts back to after serving. */
const SERVER_RECOVERY: Vec2 = { x: 0, y: COURT.halfLength + 0.5 };

export function gradeFor(chosen: number, best: number): Grade {
  const gap = best - chosen;
  if (gap <= 0.03) return 'great';
  if (gap <= 0.08) return 'good';
  if (gap <= 0.15) return 'ok';
  return 'poor';
}

function over(state: RallyState, rng: Rng, winner: 'you' | 'opp', kind: EndKind, reason: string): RallyState {
  return { ...state, rng: rng.state, phase: 'over', recover: null, ball: null, result: { winner, kind, reason } };
}

// ── Steps ────────────────────────────────────────────────────────────────────
/** Start the point: the opponent serves (first serve, then a second if it's a fault). */
export function startPoint(state: RallyState): RallyState {
  if (state.start === 'rally') {
    // A neutral feed: they play a rally ball from their baseline.
    const neutral = INCOMING_PRESETS.neutral;
    return opponentHits({
      ...state,
      oppBall: { contact: state.opp, incoming: neutral.ball, footwork: 'set', wing: 'forehand', volleying: false },
    }, true);
  }
  const rng = makeRng(state.rng);
  const shots: PlayShot[] = [];
  for (const first of [true, false]) {
    const type = chooseServeType(rng.next(), first, state.side, state.you, state.youProfile);
    const spec = serveSpec(first, type, state.difficulty);
    const target = serveTarget(type, state.side, state.you);
    const isIn = rng.next() < serveInProb(first, state.difficulty);
    const box = serviceBox(state.side);
    const fault = isIn ? null : faultLanding(rng.next(), rng.next(), target, state.side);
    const landing = fault
      ? fault.landing
      : {
          x: clamp(target.x + (rng.next() - 0.5) * 0.5, box.minX + 0.15, box.maxX - 0.15),
          y: clamp(target.y + (rng.next() - 0.5) * 0.6, box.minY + 0.15, -2.6),
        };
    const path = servePath(state.opp, landing, spec);
    shots.push({
      by: 'opp',
      from: state.opp,
      shot: 'serve',
      shotLabel: spec.label,
      target,
      cellId: '',
      outcome: fault ? fault.kind : 'in',
      landing,
      footwork: 'set',
      contactHeightM: spec.contactHeightM,
      makeProb: serveInProb(first, state.difficulty),
      pointWinProb: 0.5,
      directionLabel: SERVE_TYPE_LABEL[type],
      explanation: '',
      path,
      fault: !!fault,
    });
    if (fault) {
      if (!first) {
        return over({ ...state, shots: [...state.shots, ...shots] }, rng, 'you', 'double-fault', `Double fault — the second serve went ${outcomeText[fault.kind]}.`);
      }
      continue;
    }
    return {
      ...state,
      rng: rng.state,
      shots: [...state.shots, ...shots],
      phase: 'position',
      incoming: { path, label: spec.label, serve: true, forcedErrorProb: first ? 0.3 : 0.1 },
      // Serve-and-volley: they follow the serve in to the first-volley spot.
      opp: ARCHETYPES[state.archetype].serveVolley ? { x: clamp(landing.x * 0.3, -1.6, 1.6), y: 6.4 } : SERVER_RECOVERY,
    };
  }
  return state; // unreachable
}

/** The opponent plays `state.oppBall` from `state.opp` (world), against you at `state.you`. */
/** `feed`: a neutral starter ball, always safe and always in. */
function opponentHits(state: RallyState, feed = false): RallyState {
  const rng = makeRng(state.rng);
  const ball = state.oppBall!;
  const diff = DIFFICULTY[state.difficulty];
  const arch = ARCHETYPES[state.archetype];
  const oppFrameY = -state.opp.y;
  // Returning a serve, players (of every style) mostly play for margin: deep and through the middle.
  const returning = state.shots[state.shots.length - 1]?.shot === 'serve';
  const lens: HeatmapMode = feed || returning ? 'high-percentage' : arch.lens(ball.incoming.speedKmh);
  const options = evaluateOptions(
    scenario(state.opp, state.you, state.oppProfile, state.youProfile, ball, lens),
    shotsFor(ball, oppFrameY),
    'far',
  );
  const biased = (o: ShotOption) => o.heatmap.best.score + (arch.shotBias[o.shot] ?? 0);
  const option = feed ? bestOption(options) : options.reduce((a, b) => (biased(b) > biased(a) ? b : a));
  const T = diff.temperature * arch.temperatureScale;
  let chosen = feed ? option.heatmap.best : pickCell(rng, option.heatmap.cells, T);
  if (!feed && state.oppZoneGrid) {
    // Zone game: they pick a zone like you do, then the ball lands somewhere inside it.
    // In a big zone (the 7-spot T, deep middle) a player aims at its better part: its best 30 cells,
    // about a Medium zone's worth. Zones are compared on the cells they would actually aim at.
    const zv = zoneValues(option.heatmap, state.oppZoneGrid).map((z) => {
      const inside = cellsInZone(option.heatmap, z.zone);
      const pool = inside.length > 30 ? [...inside].sort((a, b) => b.score - a.score).slice(0, 30) : inside;
      return { ...z, pool, score: pool.length ? pool.reduce((t, c) => t + c.score, 0) / pool.length : z.score };
    });
    const zMax = Math.max(...zv.map((z) => z.score));
    const w = zv.map((z) => Math.exp((z.score - zMax) / T));
    let u = rng.next() * w.reduce((a, b) => a + b, 0);
    let pickZ = zv[zv.length - 1]!;
    for (let i = 0; i < zv.length; i++) {
      u -= w[i]!;
      if (u <= 0) {
        pickZ = zv[i]!;
        break;
      }
    }
    chosen = pickZ.pool.length ? pickCell(rng, pickZ.pool, T * 2.5) : pickZ.aim;
  }
  const outcome = feed ? 'in' : rollOutcome(rng, scaleMiss(chosen, returning ? 1 : (arch.missScale ?? 1)));
  const model = resolveShotModel(option.shot, state.oppProfile);
  const pts = worldPoints(chosen, 'far');
  const m = chosen.metrics;
  const landing = rotate(landingPoint(rng, chosen, outcome));
  const tr = m.trajectory;
  // Their style shapes the ball: pace, a higher arc (moonballs) and a taller bounce. Not on volleys.
  const shape = feed || ball.volleying ? {} : (arch.ball ?? {});
  const pace = m.paceKmh * (shape.paceScale ?? 1);
  const arc = shape.arcPeakM && outcome === 'in' ? arcThrough(tr.h0, distance(state.opp, landing), shape.arcPeakM) : null;
  const path = buildPath({
    from: state.opp,
    bounce: landing,
    h0: tr.h0,
    slope: arc ? arc.slope : tr.slope,
    k: arc ? arc.k : tr.k,
    speedMs: (pace / 3.6) * PHYSICS.dragSpeedFactor,
    postSpeedFactor: model.postBounceSpeedFactor,
    bounceHeightM: m.bounceHeightM * (shape.bounceScale ?? 1),
    peakDistM: model.postBounceTravelM * 1.2 * (shape.bounceScale ?? 1),
    spin: model.spin,
    speedKmh: pace,
  });

  const shot: PlayShot = {
    by: 'opp',
    from: state.opp,
    shot: option.shot,
    shotLabel: model.label,
    target: pts.target,
    cellId: chosen.cell.id,
    outcome,
    landing,
    footwork: ball.footwork,
    contactHeightM: m.contactHeightM,
    makeProb: m.makeProb,
    pointWinProb: m.pointWinProb,
    directionLabel: m.directionLabel,
    explanation: chosen.explanation,
    path,
    zone: state.oppZoneGrid ? nearZoneAt(pts.target, state.oppZoneGrid)?.label : undefined,
  };
  const next: RallyState = { ...state, shots: [...state.shots, shot], oppBall: null, recover: null };
  const theirShot = `Their ${model.shortLabel}${returning ? ' return' : ''}`;
  if (outcome !== 'in') return over(next, rng, 'you', 'unforced-error', `${theirShot} went ${outcomeText[outcome]}.`);
  if (next.shots.length >= MAX_SHOTS) return over(next, rng, 'you', 'limit', 'Rally limit reached — call it yours.');

  // They recover while the ball travels (their style decides how deep, or whether they come in).
  const rush = !feed && arch.rushesNet && (option.shot === 'approach' || state.opp.y < 9.5 || rng.next() < 0.3);
  const target: Vec2 = rush ? { x: pts.recovery.x * 0.5, y: 3.4 } : { x: pts.recovery.x, y: pts.recovery.y + arch.recoverDepthM };
  const noise = () => (rng.next() - 0.5) * 2 * diff.recoveryNoiseM;
  const oppRecovered = clampToBounds(
    {
      x: lerp(state.opp.x, target.x, diff.recoveryAccuracy) + noise(),
      y: lerp(state.opp.y, target.y, diff.recoveryAccuracy) + noise() * 0.5,
    },
    'opponent',
  );
  return {
    ...next,
    rng: rng.state,
    phase: 'position',
    opp: oppRecovered,
    incoming: {
      path,
      label: `${theirShot} ${m.directionLabel.toLowerCase()}`,
      serve: false,
      forcedErrorProb: m.forcedErrorProb * PLAY_TUNING.forcedErrorScale,
    },
  };
}

/** You commit to where you'll meet the ball. Decides reach, wing, height and footwork. */
export function confirmPosition(state: RallyState, body: Vec2): RallyState {
  if (state.phase !== 'position' || !state.incoming) return state;
  const rng = makeRng(state.rng);
  const inc = state.incoming;
  const pv = previewPosition(inc.path, state.you, body, state.youProfile, inc.serve);
  // Grade the footwork on the ball you're meeting (recorded on their shot).
  const shotsGraded = state.shots.slice();
  const lastIdx = shotsGraded.length - 1;
  if (lastIdx >= 0) {
    shotsGraded[lastIdx] = { ...shotsGraded[lastIdx]!, positioning: gradePosition(inc.path, state.you, body, state.youProfile, inc.serve) };
  }
  state = { ...state, shots: shotsGraded };
  if (!pv || !pv.reachable) {
    return over({ ...state, you: body }, rng, 'opp', 'unreachable', `${inc.label}: ${pv?.problem ?? 'no playable ball there'}, so it's their point.`);
  }
  const pressureFrom = inc.serve ? 0.55 : PLAY_TUNING.forcedErrorMinRatio;
  if (pv.ratio > pressureFrom && rng.next() < inc.forcedErrorProb * (inc.serve ? pv.ratio : 1)) {
    return over(
      { ...state, you: body },
      rng,
      'opp',
      'forced-error',
      `Forced error: you got to it (${pv.runM.toFixed(1)} m in ${pv.timeS.toFixed(2)} s) but ${inc.serve ? 'the serve' : 'their shot'} rushed you into a miss.`,
    );
  }
  const ball: BallToPlay = {
    contact: pv.contact,
    incoming: { speedKmh: inc.path.speedKmh, spin: inc.path.spin, heightM: pv.heightM },
    footwork: pv.footwork,
    wing: pv.wing,
    volleying: pv.volleying,
    stage: pv.stage,
  };
  return { ...state, rng: rng.state, phase: 'decide', you: body, ball };
}

/** Shot clock: you didn't commit in time, so the ball gets past you and it's their point. */
export function lateToBall(state: RallyState): RallyState {
  if (state.phase !== 'position' || !state.incoming) return state;
  const rng = makeRng(state.rng);
  return over(state, rng, 'opp', 'unreachable', `Too slow: the shot clock ran out before you met ${state.incoming.serve ? 'the serve' : 'their ball'}.`);
}

/**
 * You hit `shot` at the cell `cellId`. `opts.makeProb` replaces the target's make chance (the miss
 * split between net / wide / long keeps its shape); `opts.label` renames the stroke (e.g. an intent).
 */
export function playYourShot(state: RallyState, shot: ShotTypeId, cellId: string, opts: { makeProb?: number; label?: string; zone?: string } = {}): RallyState {
  if (state.phase !== 'decide' || !state.ball) return state;
  const rng = makeRng(state.rng);
  const options = yourOptions(state, GRADING_LENS);
  const mine = options.find((o) => o.shot === shot) ?? options[0]!;
  const chosen = mine.heatmap.byId.get(cellId) ?? mine.heatmap.best;
  const bestOpt = options.reduce((a, b) => (b.heatmap.best.metrics.pointWinProb > a.heatmap.best.metrics.pointWinProb ? b : a));
  const best = bestOpt.heatmap.best;
  const base = resolveShotModel(mine.shot, state.youProfile);
  const model = opts.label ? { ...base, label: opts.label, shortLabel: opts.label.toLowerCase() } : base;
  let m = chosen.metrics;
  if (opts.makeProb !== undefined) {
    const miss = m.pNet + m.pWide + m.pLong;
    const want = 1 - opts.makeProb;
    const k = miss > 1e-6 ? want / miss : 0;
    m = miss > 1e-6 ? { ...m, makeProb: opts.makeProb, pNet: m.pNet * k, pWide: m.pWide * k, pLong: m.pLong * k } : { ...m, makeProb: opts.makeProb, pNet: want };
  }
  const outcome = rollOutcome(rng, { ...chosen, metrics: m });

  const record: PlayShot = {
    by: 'you',
    from: state.ball.contact,
    shot: mine.shot,
    shotLabel: model.label,
    target: chosen.cell.center,
    cellId: chosen.cell.id,
    outcome,
    landing: landingPoint(rng, chosen, outcome),
    footwork: state.ball.footwork,
    contactHeightM: m.contactHeightM,
    makeProb: m.makeProb,
    pointWinProb: m.pointWinProb,
    directionLabel: m.directionLabel,
    explanation: chosen.explanation,
    best: {
      shot: bestOpt.shot,
      shotLabel: resolveShotModel(bestOpt.shot, state.youProfile).label,
      target: best.cell.center,
      cellId: best.cell.id,
      pointWinProb: best.metrics.pointWinProb,
      directionLabel: best.metrics.directionLabel,
      status: best.status,
    },
    status: chosen.status,
    ctx: { ball: state.ball, opp: state.opp },
    grade: gradeFor(m.pointWinProb, best.metrics.pointWinProb),
    zone: opts.zone,
  };
  const next: RallyState = { ...state, shots: [...state.shots, record], ball: null, incoming: null };
  const yours = `Your ${model.shortLabel}`;

  if (outcome !== 'in') return over(next, rng, 'opp', 'unforced-error', `${yours} went ${outcomeText[outcome]} (${Math.round(m.makeProb * 100)}% make chance).`);
  if (isWinner(rng, m)) {
    return over(next, rng, 'you', 'winner', `Winner! They needed ${m.opponentRunM.toFixed(1)} m in ${m.opponentTimeS.toFixed(2)} s.`);
  }
  if (isForcedError(rng, m)) {
    return over(next, rng, 'you', 'forced-error', `Forced error: your ${model.shortLabel} rushed them and they missed.`);
  }

  // They get to it.
  const oppContact = clampToBounds(m.interceptPoint, 'opponent');
  next.shots[next.shots.length - 1] = { ...record, continuation: oppContact };
  const oppVolley = m.interceptKind === 'volley';
  const oppBall: BallToPlay = {
    contact: oppContact,
    incoming: { speedKmh: m.paceKmh, spin: model.spin, heightM: oppVolley ? m.interceptHeightM : m.bounceHeightM },
    footwork: footworkFrom(m.reachRatio, state.opp, oppContact, -1),
    // Their wing in their own (rotated) frame.
    wing: nearWing(state.oppProfile, rotate(state.opp), rotate(oppContact)),
    volleying: oppVolley,
  };
  // How far you can move before they strike: their time to the ball, less your follow-through.
  const extra = state.ball.footwork === 'stretched' ? 0.25 : state.ball.footwork === 'backpedaling' ? 0.15 : 0;
  const timeS = Math.max(0.3, m.opponentTimeS + PHYSICS.opponentReactionS - PHYSICS.hitterFollowThroughS - extra);
  return {
    ...next,
    rng: rng.state,
    phase: 'recover',
    oppBall,
    recover: { from: state.you, radiusM: PHYSICS.hitterSpeedMs * timeS, recommended: m.recoverySpot },
  };
}

/** Clamp a proposed recovery position to what you can reach in time (and to the court surround). */
export function clampRecovery(state: RallyState, p: Vec2): Vec2 {
  const rec = state.recover;
  let q = p;
  if (rec) {
    const d = distance(rec.from, p);
    if (d > rec.radiusM) {
      const k = rec.radiusM / d;
      q = { x: rec.from.x + (p.x - rec.from.x) * k, y: rec.from.y + (p.y - rec.from.y) * k };
    }
  }
  const b = PLACEMENT_BOUNDS.hitter;
  return { x: clamp(q.x, b.minX, b.maxX), y: clamp(q.y, b.minY, b.maxY) };
}

/** You commit to a recovery position; the opponent then plays their shot. */
export function confirmRecovery(state: RallyState, position: Vec2): RallyState {
  if (state.phase !== 'recover' || !state.recover || !state.oppBall) return state;
  const chosen = clampRecovery(state, position);
  const shots = state.shots.slice();
  const last = shots[shots.length - 1];
  if (last && last.by === 'you') {
    // Judge against the best spot you could actually reach in the time.
    const reachableBest = clampRecovery(state, state.recover.recommended);
    const offByM = distance(chosen, reachableBest);
    shots[shots.length - 1] = {
      ...last,
      recovery: { chosen, recommended: reachableBest, offByM, grade: gradeRecovery(offByM), radiusM: state.recover.radiusM },
    };
  }
  return opponentHits({ ...state, shots, you: chosen, opp: state.oppBall.contact });
}

/** Looking back at one of your shots: the heatmap for the shot you played, your target, and the best target per lens. */
export interface ShotReview {
  heatmap: HeatmapResult;
  chosen: CellResult;
  lensBests: { mode: HeatmapMode; shot: ShotTypeId; result: CellResult }[];
}

export function reviewShot(state: RallyState, s: PlayShot): ShotReview | null {
  if (s.by !== 'you' || !s.ctx || s.shot === 'serve') return null;
  const { ball, opp } = s.ctx;
  const shots = shotsFor(ball, ball.contact.y);
  const lensBests = HEATMAP_MODES.map((lens) => {
    const opts = evaluateOptions(scenario(ball.contact, opp, state.youProfile, state.oppProfile, ball, lens.id, ARCHETYPES[state.archetype].traits), shots);
    const o = bestOption(opts);
    return { mode: lens.id, shot: o.shot, result: o.heatmap.best, opts };
  });
  const graded = lensBests.find((l) => l.mode === GRADING_LENS)!;
  const played = graded.opts.find((o) => o.shot === s.shot) ?? graded.opts[0]!;
  const chosen = played.heatmap.byId.get(s.cellId) ?? played.heatmap.best;
  return { heatmap: played.heatmap, chosen, lensBests: lensBests.map(({ mode, shot, result }) => ({ mode, shot, result })) };
}

/**
 * You serve at `target` (world, in their box) with `style`. A fault on the first serve gives you a
 * second; a fault on the second is a double fault. An in-serve is an ace if they can't reach it, a
 * service winner if it rushes them into an error, otherwise they return it while you recover.
 */
export function serveYours(state: RallyState, target: Vec2, style: YourServeStyle): RallyState {
  if (state.phase !== 'serve') return state;
  const rng = makeRng(state.rng);
  const sv = YOUR_SERVE[style];
  const first = !state.secondServe;
  const type = classifyServe(target);
  const pIn = yourServeInProb(target, state.side, style);
  const isIn = rng.next() < pIn;
  const box = farServiceBox(state.side);
  const fault = isIn ? null : faultLanding(rng.next(), rng.next(), rotate(target), state.side);
  const landing = fault
    ? rotate(fault.landing)
    : {
        x: clamp(target.x + (rng.next() - 0.5) * 0.4, box.minX + 0.05, box.maxX - 0.05),
        y: clamp(target.y + (rng.next() - 0.5) * 0.5, 0.5, box.maxY - 0.05),
      };
  const spec: ServeSpec = { ...sv.spec, first, type, speedKmh: sv.speedKmh, label: `${first ? 'First' : 'Second'} serve, ${sv.label.toLowerCase()}` };
  const path = servePath(state.you, landing, spec);
  const record: PlayShot = {
    by: 'you',
    from: state.you,
    shot: 'serve',
    shotLabel: `${spec.label} ${SERVE_TYPE_LABEL[type]}`,
    target,
    cellId: '',
    outcome: fault ? fault.kind : 'in',
    landing,
    footwork: 'set',
    contactHeightM: spec.contactHeightM,
    makeProb: pIn,
    pointWinProb: 0.5,
    directionLabel: SERVE_TYPE_LABEL[type],
    explanation: '',
    path,
    fault: !!fault,
  };
  const shots = [...state.shots, record];
  if (fault) {
    if (first) return { ...state, rng: rng.state, shots, secondServe: true };
    return over({ ...state, shots }, rng, 'opp', 'double-fault', `Double fault: your second serve went ${outcomeText[fault.kind]} (${Math.round(pIn * 100)}% to go in).`);
  }

  // Their return: they move like you would, seen from their end, a little less precisely at lower levels.
  const diff = DIFFICULTY[state.difficulty];
  const theirPath = rotatePath(path);
  const start = rotate(state.opp);
  const aim = hintPosition(theirPath, start, state.oppProfile, true);
  const noise = () => (rng.next() - 0.5) * diff.recoveryNoiseM * 0.8;
  const body = { x: aim.x + noise(), y: aim.y + noise() };
  const pv = previewPosition(theirPath, start, body, state.oppProfile, true);
  const what = `${sv.label} serve ${SERVE_TYPE_LABEL[type]}`;
  // Clean aces, plus touch aces when they only just get there.
  const touchAce = !!pv && pv.ratio > 0.6 && rng.next() < (pv.ratio - 0.6) * (first ? 0.9 : 0.35);
  if (!pv || !pv.reachable || touchAce) {
    return over({ ...state, shots }, rng, 'you', 'ace', `Ace! ${what} at ${sv.speedKmh} km/h: they couldn't get a racket on it.`);
  }
  const weakSide = pv.wing === 'backhand' ? 1.25 : 1;
  if (rng.next() < sv.forcedError * Math.min(1.2, 0.4 + pv.ratio) * weakSide * (first ? 1 : 0.8)) {
    return over({ ...state, shots }, rng, 'you', 'forced-error', `Service winner: your ${what} rushed their ${pv.wing} return into an error.`);
  }
  const contact = rotate(pv.contact);
  shots[shots.length - 1] = { ...record, continuation: contact };
  const oppBall: BallToPlay = {
    contact,
    incoming: { speedKmh: sv.speedKmh, spin: sv.spec.spin, heightM: pv.heightM },
    footwork: pv.footwork,
    wing: pv.wing,
    volleying: false,
  };
  // You land from the serve and recover while they get to it.
  const timeS = Math.max(0.35, pv.timeS - 0.45);
  return {
    ...state,
    rng: rng.state,
    shots,
    phase: 'recover',
    oppBall,
    recover: {
      from: state.you,
      radiusM: PHYSICS.hitterSpeedMs * timeS,
      recommended: { x: clamp(contact.x * 0.3, -2.5, 2.5), y: -(COURT.halfLength + 0.3) },
    },
  };
}

/** Your court zone right now (for labels). */
export const yourZone = (state: RallyState) => courtZone(state.you.y);

/** Footwork effect, re-exported for UI copy. */
export { FOOTWORK_EFFECT };
