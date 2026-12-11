/**
 * The opponent's serve (far half) into your service box (near half).
 * Deuce court = your right-hand box (x > 0); ad court = your left (x < 0).
 * The server stands just beside the centre mark on the diagonal side.
 */
import { COURT, type Vec2 } from '../courtGeometry';
import type { Difficulty } from './rally';
import { nearWing, type PlayerProfile, type SpinKind } from '../shotModels';

export type ServeSide = 'deuce' | 'ad';
export type ServeType = 'wide' | 'body' | 't';

export const SERVE_TYPE_LABEL: Record<ServeType, string> = { wide: 'out wide', body: 'into the body', t: 'down the T' };

/** +1 for the deuce box (x > 0), −1 for the ad box. */
export const sideSign = (side: ServeSide): 1 | -1 => (side === 'deuce' ? 1 : -1);

export const sideForPoint = (pointIndex: number): ServeSide => (pointIndex % 2 === 0 ? 'deuce' : 'ad');

export function serverPosition(side: ServeSide): Vec2 {
  return { x: -sideSign(side) * 0.8, y: COURT.halfLength + 0.25 };
}

/** A sensible return position: just behind the baseline, near the singles sideline of the box. */
export function receiverReady(side: ServeSide): Vec2 {
  return { x: sideSign(side) * 2.6, y: -(COURT.halfLength + 0.7) };
}

export function serviceBox(side: ServeSide) {
  const s = sideSign(side);
  const xs = [0, s * COURT.halfSinglesWidth].sort((a, b) => a - b) as [number, number];
  return { minX: xs[0], maxX: xs[1], minY: -COURT.serviceLineDepth, maxY: 0 };
}

export function serveTarget(type: ServeType, side: ServeSide, receiver: Vec2): Vec2 {
  const s = sideSign(side);
  switch (type) {
    case 't':
      return { x: s * 0.35, y: -5.85 };
    case 'wide':
      return { x: s * 3.65, y: -5.4 };
    case 'body':
      return { x: s * Math.min(3.3, Math.max(0.9, Math.abs(receiver.x) - 0.25)), y: -5.3 };
  }
}

export interface ServeSpec {
  first: boolean;
  type: ServeType;
  speedKmh: number;
  spin: SpinKind;
  gravityFactor: number;
  bounceHeightM: number;
  peakDistM: number;
  postSpeedFactor: number;
  contactHeightM: number;
  label: string;
}

const PACE: Record<Difficulty, { first: number; second: number; firstIn: number; secondIn: number }> = {
  club: { first: 120, second: 96, firstIn: 0.58, secondIn: 0.88 },
  strong: { first: 135, second: 104, firstIn: 0.62, secondIn: 0.91 },
  coach: { first: 150, second: 110, firstIn: 0.66, secondIn: 0.93 },
};

export const serveInProb = (first: boolean, d: Difficulty) => (first ? PACE[d].firstIn : PACE[d].secondIn);

export function serveSpec(first: boolean, type: ServeType, d: Difficulty): ServeSpec {
  const label = `${first ? 'First' : 'Second'} serve ${SERVE_TYPE_LABEL[type]}`;
  return first
    ? { first, type, speedKmh: PACE[d].first, spin: 'flat', gravityFactor: 1.15, bounceHeightM: 1.05, peakDistM: 4.6, postSpeedFactor: 0.7, contactHeightM: 2.65, label }
    : { first, type, speedKmh: PACE[d].second, spin: 'topspin', gravityFactor: 1.75, bounceHeightM: 1.45, peakDistM: 3.6, postSpeedFactor: 0.62, contactHeightM: 2.55, label };
}

/** Servers aim at your backhand more often; second serves also go to the body. */
export function chooseServeType(u: number, first: boolean, side: ServeSide, receiver: Vec2, profile: PlayerProfile): ServeType {
  const wideIsBackhand = nearWing(profile, receiver, serveTarget('wide', side, receiver)) === 'backhand';
  const toBackhand: ServeType = wideIsBackhand ? 'wide' : 't';
  const toForehand: ServeType = wideIsBackhand ? 't' : 'wide';
  const weights: [ServeType, number][] = first
    ? [
        [toBackhand, 0.5],
        [toForehand, 0.3],
        ['body', 0.2],
      ]
    : [
        [toBackhand, 0.5],
        ['body', 0.35],
        [toForehand, 0.15],
      ];
  let acc = 0;
  for (const [t, w] of weights) {
    acc += w;
    if (u < acc) return t;
  }
  return 'body';
}

/** Where a fault ends up: long, wide of the box, or in the net. */
export function faultLanding(u: number, v: number, target: Vec2, side: ServeSide): { landing: Vec2; kind: 'net' | 'wide' | 'long' } {
  const box = serviceBox(side);
  if (u < 0.35) return { landing: { x: target.x, y: -0.05 }, kind: 'net' };
  if (u < 0.7) return { landing: { x: target.x * 0.9, y: box.minY - 0.3 - v * 0.9 }, kind: 'long' };
  const outside = Math.abs(target.x) > COURT.halfSinglesWidth / 2 ? sideSign(side) * (COURT.halfSinglesWidth + 0.25 + v * 0.6) : -sideSign(side) * (0.2 + v * 0.4);
  return { landing: { x: outside, y: target.y }, kind: 'wide' };
}

// ── Your serve (near half → their box on the far half) ───────────────────────
export type YourServeStyle = 'flat' | 'slice' | 'kick';

export const YOUR_SERVE: Record<
  YourServeStyle,
  { label: string; blurb: string; speedKmh: number; baseIn: number; forcedError: number; spec: Omit<ServeSpec, 'first' | 'type' | 'speedKmh' | 'label'> }
> = {
  flat: {
    label: 'Flat',
    blurb: 'Fastest, lowest margin. Wins free points when it goes in.',
    speedKmh: 140,
    baseIn: 0.7,
    forcedError: 0.34,
    spec: { spin: 'flat', gravityFactor: 1.15, bounceHeightM: 1.05, peakDistM: 4.6, postSpeedFactor: 0.7, contactHeightM: 2.65 },
  },
  slice: {
    label: 'Slice',
    blurb: 'Curves and stays low, good out wide. Medium pace and margin.',
    speedKmh: 125,
    baseIn: 0.84,
    forcedError: 0.24,
    spec: { spin: 'backspin', gravityFactor: 1.3, bounceHeightM: 0.85, peakDistM: 4.2, postSpeedFactor: 0.66, contactHeightM: 2.6 },
  },
  kick: {
    label: 'Kick',
    blurb: 'Heavy topspin, clears the net high and jumps up. The safe second serve.',
    speedKmh: 110,
    baseIn: 0.95,
    forcedError: 0.13,
    spec: { spin: 'topspin', gravityFactor: 1.75, bounceHeightM: 1.5, peakDistM: 3.6, postSpeedFactor: 0.62, contactHeightM: 2.55 },
  },
};

/** Their box when you serve: the far-half mirror of `serviceBox`. */
export function farServiceBox(side: ServeSide) {
  const b = serviceBox(side);
  return { minX: -b.maxX, maxX: -b.minX, minY: -b.maxY, maxY: -b.minY };
}

/** Inside this distance from the lines a serve loses some of its chance of going in. */
export const SERVE_FULL_MARGIN_M = 0.8;

/** Margin (m) from the nearest line that counts (sideline / centre line / service line); negative = outside. */
export function boxMargin(target: Vec2, side: ServeSide): number {
  const b = farServiceBox(side);
  return Math.min(target.x - b.minX, b.maxX - target.x, b.maxY - target.y, target.y - 0.4);
}

/** Chance your serve lands in, from the style and how close to the lines you aim. */
export function yourServeInProb(target: Vec2, side: ServeSide, style: YourServeStyle): number {
  const m = boxMargin(target, side);
  if (m < 0) return 0.03;
  return YOUR_SERVE[style].baseIn * (0.55 + 0.45 * Math.min(1, m / SERVE_FULL_MARGIN_M));
}

/** Distance from the centre line (m) where the T lane ends and the wide lane starts. */
export const SERVE_LANE_EDGES: [number, number] = [1.1, 2.9];

/** Wide / body / T, from how far from the centre line you aim. */
export function classifyServe(target: Vec2): ServeType {
  const ax = Math.abs(target.x);
  if (ax < SERVE_LANE_EDGES[0]) return 't';
  if (ax > SERVE_LANE_EDGES[1]) return 'wide';
  return 'body';
}
