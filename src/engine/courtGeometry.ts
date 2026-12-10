/**
 * Court geometry for a top-down tennis court, singles or doubles.
 *
 * World coordinates are metres with the origin at the centre of the net:
 *   x: across the court (singles sidelines at ±4.115, doubles sidelines at ±5.485)
 *   y: along the court; y < 0 is the hitter's (near) half, y > 0 the opponent's (far) half.
 */
import { clamp } from './mathUtils';

export interface Vec2 {
  x: number;
  y: number;
}

export type CourtFormat = 'singles' | 'doubles';

export const COURT = {
  singlesWidth: 8.23,
  halfSinglesWidth: 8.23 / 2,
  doublesWidth: 10.97,
  halfDoublesWidth: 10.97 / 2,
  alleyWidth: (10.97 - 8.23) / 2,
  /** Net to baseline. */
  halfLength: 11.885,
  /** Net to service line. */
  serviceLineDepth: 6.4,
  netHeightCenter: 0.914,
  netHeightPost: 1.07,
  /** Net posts stand 0.914 m outside each doubles sideline; the net always spans post to post. */
  netPostX: 10.97 / 2 + 0.914,
  /** Singles sticks prop the net to 1.07 m, 0.914 m outside each singles sideline. */
  singlesStickX: 8.23 / 2 + 0.914,
} as const;

/** Half-width of the playing court for a format. */
export const halfWidthFor = (format: CourtFormat): number =>
  format === 'singles' ? COURT.halfSinglesWidth : COURT.halfDoublesWidth;

/**
 * Target grid. Singles: 18 × 24 over the singles court. Doubles keeps the same cell size and
 * adds the alleys (each alley is exactly 3 cells wide) → 24 × 24.
 */
export const CELL_WIDTH = COURT.singlesWidth / 18;
export const CELL_DEPTH = COURT.halfLength / 24;
export const GRID_FOR: Record<CourtFormat, { cols: number; rows: number }> = {
  singles: { cols: 18, rows: 24 },
  doubles: { cols: 24, rows: 24 },
};

/**
 * Run-off around the court (ITF recommended minimums for tournament courts):
 * 6.40 m behind each baseline and 3.66 m beyond each doubles sideline.
 */
export const RUNOFF = {
  behindBaseline: 6.4,
  besideSideline: 3.66,
  /** Fence-to-fence extents measured from the centre of the net. */
  halfWidth: 10.97 / 2 + 3.66,
  halfLength: 11.885 + 6.4,
} as const;

export type PlayerRole = 'hitter' | 'partner' | 'opponent' | 'opponent2';

/** Where each player may be placed: anywhere on their side, out to just inside the fence. */
const FENCE_GAP = 0.4;
const NEAR = {
  minX: -RUNOFF.halfWidth + FENCE_GAP,
  maxX: RUNOFF.halfWidth - FENCE_GAP,
  minY: -RUNOFF.halfLength + FENCE_GAP,
  maxY: -0.6,
} as const;
const FAR = {
  minX: -RUNOFF.halfWidth + FENCE_GAP,
  maxX: RUNOFF.halfWidth - FENCE_GAP,
  minY: 0.6,
  maxY: RUNOFF.halfLength - FENCE_GAP,
} as const;
export const PLACEMENT_BOUNDS: Record<PlayerRole, { minX: number; maxX: number; minY: number; maxY: number }> = {
  hitter: NEAR,
  partner: NEAR,
  opponent: FAR,
  opponent2: FAR,
};

export interface TargetCell {
  id: string;
  /** 0 = row touching the net, rows − 1 = row on the baseline. */
  row: number;
  /** 0 = far-left from the hitter's view, cols − 1 = far-right. */
  col: number;
  center: Vec2;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** Cell lies in a doubles alley. */
  alley: boolean;
}

// ── Vector helpers ─────────────────────────────────────────────────────────────
export const vec = (x: number, y: number): Vec2 => ({ x, y });
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Vec2, k: number): Vec2 => ({ x: a.x * k, y: a.y * k });
export const length = (a: Vec2): number => Math.hypot(a.x, a.y);
export const distance = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);
export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y;
export function normalize(a: Vec2): Vec2 {
  const len = length(a);
  return len === 0 ? { x: 0, y: 0 } : { x: a.x / len, y: a.y / len };
}
/** Unsigned angle between two vectors, in radians. */
export function angleBetween(a: Vec2, b: Vec2): number {
  const la = length(a);
  const lb = length(b);
  if (la === 0 || lb === 0) return 0;
  return Math.acos(clamp(dot(a, b) / (la * lb), -1, 1));
}

// ── Grid ──────────────────────────────────────────────────────────────────────
export function buildTargetGrid(format: CourtFormat): TargetCell[] {
  const { cols, rows } = GRID_FOR[format];
  const left = -halfWidthFor(format);
  const cells: TargetCell[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x0 = left + col * CELL_WIDTH;
      const y0 = row * CELL_DEPTH;
      const cx = x0 + CELL_WIDTH / 2;
      cells.push({
        id: `r${row}c${col}`,
        row,
        col,
        x0,
        x1: x0 + CELL_WIDTH,
        y0,
        y1: y0 + CELL_DEPTH,
        center: { x: cx, y: y0 + CELL_DEPTH / 2 },
        alley: Math.abs(cx) > COURT.halfSinglesWidth,
      });
    }
  }
  return cells;
}

export function cellIdAt(p: Vec2, format: CourtFormat): string | null {
  const hw = halfWidthFor(format);
  if (p.y <= 0 || p.y >= COURT.halfLength || Math.abs(p.x) >= hw) return null;
  const col = Math.floor((p.x + hw) / CELL_WIDTH);
  const row = Math.floor(p.y / CELL_DEPTH);
  return `r${row}c${col}`;
}

// ── Net & lines ───────────────────────────────────────────────────────────────
/**
 * Net height at lateral position x: 0.914 m at the centre strap rising linearly to 1.07 m at
 * the supports — the singles sticks in singles, the net posts in doubles.
 */
export function netHeightAt(x: number, format: CourtFormat): number {
  const support = format === 'singles' ? COURT.singlesStickX : COURT.netPostX;
  const t = clamp(Math.abs(x) / support);
  return COURT.netHeightCenter + (COURT.netHeightPost - COURT.netHeightCenter) * t;
}

/** Point where the straight ground path from `from` to `to` crosses the net line (y = 0). */
export function netCrossing(from: Vec2, to: Vec2): Vec2 | null {
  if (Math.sign(from.y) === Math.sign(to.y) || from.y === to.y) return null;
  const t = from.y / (from.y - to.y);
  return { x: from.x + (to.x - from.x) * t, y: 0 };
}

export const sidelineMargin = (p: Vec2, format: CourtFormat): number => halfWidthFor(format) - Math.abs(p.x);
export const baselineMargin = (p: Vec2): number => COURT.halfLength - Math.abs(p.y);

export function clampToBounds(p: Vec2, role: PlayerRole): Vec2 {
  const b = PLACEMENT_BOUNDS[role];
  return { x: clamp(p.x, b.minX, b.maxX), y: clamp(p.y, b.minY, b.maxY) };
}

// ── Direction ─────────────────────────────────────────────────────────────────
export type ShotDirection = 'crosscourt' | 'down-the-line' | 'middle' | 'angled-left' | 'angled-right';

export const DIRECTION_LABEL: Record<ShotDirection, string> = {
  crosscourt: 'Crosscourt',
  'down-the-line': 'Down the line',
  middle: 'Middle',
  'angled-left': 'Wide left',
  'angled-right': 'Wide right',
};

/** Classify a target relative to where the hitter stands. */
export function classifyDirection(hitter: Vec2, target: Vec2): ShotDirection {
  const middleHalfWidth = COURT.singlesWidth / 6; // central third of the singles court
  if (Math.abs(target.x) < middleHalfWidth) return 'middle';
  if (Math.abs(hitter.x) < 0.9) return target.x < 0 ? 'angled-left' : 'angled-right';
  return Math.sign(target.x) === Math.sign(hitter.x) ? 'down-the-line' : 'crosscourt';
}

/**
 * Change-of-direction angle (degrees). The incoming ball is assumed to have come from
 * `origin` (the opponent who hit it), so 0° means "back where it came from".
 */
export function redirectAngleDeg(hitter: Vec2, origin: Vec2, target: Vec2): number {
  return (angleBetween(sub(origin, hitter), sub(target, hitter)) * 180) / Math.PI;
}

/** The two extreme reply targets on the hitter's side (sidelines at depth `extremeY`). */
export function replyExtremePoints(extremeY: number, format: CourtFormat): [Vec2, Vec2] {
  const hw = halfWidthFor(format);
  return [
    { x: -hw, y: extremeY },
    { x: hw, y: extremeY },
  ];
}

/**
 * Point on the bisector of the angle a–origin–b, intersected with the line y = atY.
 * Used for recovery positions: stand on the bisector of the replies you must cover.
 */
export function bisectorPoint(origin: Vec2, a: Vec2, b: Vec2, atY: number, halfWidth: number): Vec2 {
  const bis = normalize(add(normalize(sub(a, origin)), normalize(sub(b, origin))));
  if (bis.y === 0) return { x: 0, y: atY };
  const t = (atY - origin.y) / bis.y;
  const x = origin.x + bis.x * t;
  return { x: clamp(x, -halfWidth + 0.3, halfWidth - 0.3), y: atY };
}
