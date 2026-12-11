/**
 * Target zones on the far half, for training placement at the level a player actually aims at.
 * Two grids:
 *   Spots · 8   the 7 attack spots at their own sizes (7 Shot Tennis): side channels 1 m inside the
 *               sidelines for the corners (4 / 6) and the angle (5), a wide centre for 1 (inside the
 *               service line), 2 (beyond it) and 3 (deep middle), and the touch zone (7). The default.
 *   Target · 12 4 depths × 3 lanes (2 m sides, 4.23 m middle) with a row straddling the service line, numbered with the same spots.
 * A zone's value is the mean score of the heatmap cells aimed at it: aiming at a zone means the ball
 * lands somewhere in it, not on its best spot.
 */
import { COURT, type Vec2 } from '../courtGeometry';
import { HEATMAP_MODES, type CellResult, type HeatmapMode, type HeatmapResult } from '../heatmapCalculator';
import type { DrillGrade } from './scenarios';

export type ZoneGridId = 'spots' | 'target';
/** `${grid}:${row}-${col}`; row 0 is nearest the net, col 0 is on your left. */
export type ZoneId = string;

export interface Zone {
  id: ZoneId;
  grid: ZoneGridId;
  row: number;
  col: number;
  label: string;
  /** A one-word name drawn inside the zone. */
  short?: string;
  /** The tactical spot number (see tactics.ts); '4·6' is a deep corner, 4 or 6 by direction. */
  spot?: string;
  x0: number;
  x1: number;
  /** Distance from the net (far half, hitter frame: y > 0). */
  y0: number;
  y1: number;
  center: Vec2;
  /**
   * Where you aim to hit this zone, when that differs from the zone itself: a thin channel on the
   * sideline is hit by aiming about a metre inside it and letting the spread carry the ball there.
   */
  aim?: { x0: number; x1: number; y0: number; y1: number };
}

type ZoneSpec = Omit<Zone, 'id' | 'grid' | 'center'>;

interface GridSpec {
  label: string;
  /** One word, for tight switches. */
  name: string;
  blurb: string;
  zones: ZoneSpec[];
  /** Rating font size on court. */
  font: number;
}

const L = COURT.halfLength;
const HW = COURT.halfSinglesWidth;
const SL = COURT.serviceLineDepth;
/** The 7-spot side channels: 1 m inside the singles sidelines. */
export const CHANNEL_M = 1.0;
const TOUCH = SL / 2;
/** The deep band: the last 2.74 m before the baseline. */
const DEEP = L - 2.74;
/** A channel is aimed 0.5–1.5 m inside the sideline, so the spread carries the ball into it. */
const aimLeft = (y0: number, y1: number) => ({ x0: -HW + 0.5, x1: -HW + 1.5, y0, y1 });
const aimRight = (y0: number, y1: number) => ({ x0: HW - 1.5, x1: HW - 0.5, y0, y1 });

const SPOTS_ZONES: ZoneSpec[] = [
  { row: 0, col: 0, label: 'Touch', short: 'Touch', spot: '7', x0: -HW, x1: HW, y0: 0, y1: TOUCH },
  { row: 1, col: 0, label: 'Angle left', short: 'Angle', spot: '5', x0: -HW, x1: -HW + CHANNEL_M, y0: TOUCH, y1: DEEP, aim: aimLeft(TOUCH, DEEP) },
  { row: 1, col: 1, label: 'Short T', short: 'Short T', spot: '1', x0: -HW + CHANNEL_M, x1: HW - CHANNEL_M, y0: TOUCH, y1: SL },
  { row: 2, col: 1, label: 'Deep T', short: 'Deep T', spot: '2', x0: -HW + CHANNEL_M, x1: HW - CHANNEL_M, y0: SL, y1: DEEP },
  { row: 1, col: 2, label: 'Angle right', short: 'Angle', spot: '5', x0: HW - CHANNEL_M, x1: HW, y0: TOUCH, y1: DEEP, aim: aimRight(TOUCH, DEEP) },
  { row: 3, col: 0, label: 'Deep left corner', short: 'Corner', spot: '4·6', x0: -HW, x1: -HW + CHANNEL_M, y0: DEEP, y1: L, aim: aimLeft(DEEP, L) },
  { row: 3, col: 1, label: 'Deep middle', short: 'Deep', spot: '3', x0: -HW + CHANNEL_M, x1: HW - CHANNEL_M, y0: DEEP, y1: L },
  { row: 3, col: 2, label: 'Deep right corner', short: 'Corner', spot: '4·6', x0: HW - CHANNEL_M, x1: HW, y0: DEEP, y1: L, aim: aimRight(DEEP, L) },
];

/** Target · 12: 2 m side lanes and a 4.23 m middle lane; the service-line row is 2.8 m deep, centred on the line. */
const SIDE_LANE_M = 2.0;
const LANE_X = [-HW, -HW + SIDE_LANE_M, HW - SIDE_LANE_M, HW];
const SL_BAND = [SL - 1.4, SL + 1.4] as const;
const TARGET_ROWS: { y0: number; y1: number; labels: string[]; shorts: string[]; spots: (string | undefined)[] }[] = [
  { y0: 0, y1: 2.5, labels: ['Short corner left', 'Touch', 'Short corner right'], shorts: ['Short', 'Touch', 'Short'], spots: [undefined, '7', undefined] },
  { y0: 2.5, y1: SL_BAND[0], labels: ['Sharp angle left', 'Box middle', 'Sharp angle right'], shorts: ['Sharp', 'Box', 'Sharp'], spots: [undefined, undefined, undefined] },
  { y0: SL_BAND[0], y1: SL_BAND[1], labels: ['Angle left', 'The T', 'Angle right'], shorts: ['Angle', 'T', 'Angle'], spots: ['5', '1·2', '5'] },
  { y0: SL_BAND[1], y1: L, labels: ['Deep left corner', 'Deep middle', 'Deep right corner'], shorts: ['Corner', 'Deep', 'Corner'], spots: ['4·6', '3', '4·6'] },
];
const TARGET_ZONES: ZoneSpec[] = TARGET_ROWS.flatMap((r, row) =>
  r.labels.map((label, col) => ({ row, col, label, short: r.shorts[col], spot: r.spots[col], x0: LANE_X[col]!, x1: LANE_X[col + 1]!, y0: r.y0, y1: r.y1 })),
);

export const ZONE_GRIDS: Record<ZoneGridId, GridSpec> = {
  spots: {
    label: 'Spots · 8',
    name: 'Spots',
    blurb:
      'The 7 attack spots at their own sizes: side channels 1 m inside the sidelines for the corners (4 crosscourt / 6 down the line) and the angle (5); a wide centre for 1 (inside the service line), 2 (beyond it) and 3 (deep middle); the touch zone (7) inside 3.2 m.',
    zones: SPOTS_ZONES,
    font: 14,
  },
  target: {
    label: 'Target · 12',
    name: 'Target',
    blurb:
      '12 zones, 4 depths × 3 lanes (2 m side lanes, a 4.2 m middle). The T row straddles the service line (5–7.8 m from the net); numbered with the same spots: 7 touch, 5 angle, 1·2 the T, 3 deep middle, 4 / 6 corners.',
    zones: TARGET_ZONES,
    font: 14,
  },
};
export const ZONE_GRID_ORDER: ZoneGridId[] = ['spots', 'target'];
export const DEFAULT_ZONE_GRID: ZoneGridId = 'spots';
export const isZoneGrid = (g: unknown): g is ZoneGridId => typeof g === 'string' && g in ZONE_GRIDS;

function build(grid: ZoneGridId): Zone[] {
  return ZONE_GRIDS[grid].zones.map((z) => ({
    ...z,
    id: `${grid}:${z.row}-${z.col}`,
    grid,
    center: { x: (z.x0 + z.x1) / 2, y: (z.y0 + z.y1) / 2 },
  }));
}

export const zoneFont = (grid: ZoneGridId) => ZONE_GRIDS[grid].font;

const CACHE = Object.fromEntries(ZONE_GRID_ORDER.map((g) => [g, build(g)])) as Record<ZoneGridId, Zone[]>;
export const zonesFor = (grid: ZoneGridId): Zone[] => CACHE[grid];

const gridOf = (id: ZoneId): ZoneGridId => {
  const g = id.split(':')[0] as ZoneGridId;
  return isZoneGrid(g) ? g : DEFAULT_ZONE_GRID;
};
export const zoneById = (id: ZoneId): Zone => CACHE[gridOf(id)].find((z) => z.id === id)!;

export const zoneLabel = (z: Zone | ZoneId) => (typeof z === 'string' ? zoneById(z) : z).label;

/** The zone a far-half point falls in (null outside the singles court or on your half). */
export function zoneAt(p: Vec2, grid: ZoneGridId = DEFAULT_ZONE_GRID): Zone | null {
  if (p.y <= 0 || p.y > COURT.halfLength || Math.abs(p.x) > COURT.halfSinglesWidth) return null;
  return CACHE[grid].find((z) => p.x >= z.x0 - 1e-6 && p.x <= z.x1 + 1e-6 && p.y >= z.y0 - 1e-6 && p.y <= z.y1 + 1e-6) ?? null;
}

/** A cell is aimed at the zone when its centre lies in the zone's aim box (the zone itself unless it has one). */
const inZone = (z: Zone, c: CellResult) => {
  const { x, y } = c.cell.center;
  const b = z.aim ?? z;
  return x >= b.x0 && x < b.x1 + 1e-6 && y >= b.y0 && y < b.y1 + 1e-6;
};

/** The heatmap cells you aim at to hit a zone (see Zone.aim). */
export const cellsInZone = (hm: HeatmapResult, z: Zone): CellResult[] => hm.cells.filter((c) => inZone(z, c));

/**
 * The zone a point on YOUR half falls in, named from your side ("Deep left" = deep in your
 * backcourt, on your left). Your half mirrors the far-half grid across the net.
 */
export function nearZoneAt(p: Vec2, grid: ZoneGridId = DEFAULT_ZONE_GRID): Zone | null {
  return p.y < 0 ? zoneAt({ x: p.x, y: -p.y }, grid) : null;
}

export interface ZoneValue {
  zone: Zone;
  /** Mean heatmap score of the zone's cells. */
  score: number;
  makeProb: number;
  pointWinProb: number;
  /** The cell nearest the zone's centre: where an aimed ball is played. */
  aim: CellResult;
}

export function zoneValues(hm: HeatmapResult, grid: ZoneGridId = DEFAULT_ZONE_GRID): ZoneValue[] {
  return CACHE[grid].map((zone) => {
    const near = (c: CellResult) => Math.hypot(c.cell.center.x - zone.center.x, c.cell.center.y - zone.center.y);
    const inside = hm.cells.filter((c) => inZone(zone, c));
    // A thin zone may hold no cell centre: fall back to the nearest cells.
    const cells = inside.length ? inside : [...hm.cells].sort((a, b) => near(a) - near(b)).slice(0, 2);
    const mean = (f: (c: CellResult) => number) => cells.reduce((a, c) => a + f(c), 0) / Math.max(1, cells.length);
    const aim = cells.reduce((a, c) => (near(c) < near(a) ? c : a));
    return { zone, score: mean((c) => c.score), makeProb: mean((c) => c.metrics.makeProb), pointWinProb: mean((c) => c.metrics.pointWinProb), aim };
  });
}

/** Zone bands, on 0–100 where the best zone is 100: Go ≥ 80, Risky 55–79, Avoid < 55. */
export const ZONE_BANDS = { go: 80, risky: 55 };
/** A zone needs this share of balls landing in to be a Go (or a Risky): bold targets have to be makeable. */
export const ZONE_MAKE = { go: 0.65, risky: 0.45 };

export interface ZoneRating {
  zone: Zone;
  rating: number;
  grade: DrillGrade;
  /** The lens that rates this zone highest. */
  lens: HeatmapMode;
  value: ZoneValue;
}

/**
 * Rate every zone: per lens, rescale zone values so the worst zone is 0 and the best 100, square it so
 * only zones close to the best earn a Go, and keep the lens that suits the zone best (a deep safe ball
 * and a sharp attacking angle can both be right). A zone needs 65% of balls in to be a Go and 45% to
 * be Risky.
 */
export function rateZones(maps: Partial<Record<HeatmapMode, HeatmapResult>>, grid: ZoneGridId = DEFAULT_ZONE_GRID): ZoneRating[] {
  const perLens = HEATMAP_MODES.filter((m) => maps[m.id]).map((m) => ({ lens: m.id, values: zoneValues(maps[m.id]!, grid) }));
  return CACHE[grid].map((zone, i) => {
    let top: ZoneRating | null = null;
    for (const { lens, values } of perLens) {
      const lo = Math.min(...values.map((v) => v.score));
      const hi = Math.max(...values.map((v) => v.score));
      const v = values[i]!;
      const f = Math.max(0, (v.score - lo) / Math.max(1, hi - lo));
      let rating = Math.round(100 * f * f);
      if (v.makeProb < ZONE_MAKE.go) rating = Math.min(rating, ZONE_BANDS.go - 1);
      if (v.makeProb < ZONE_MAKE.risky) rating = Math.min(rating, ZONE_BANDS.risky - 1);
      if (!top || rating > top.rating) top = { zone, rating, grade: 'avoid', lens, value: v };
    }
    const r = top!;
    r.grade = r.rating >= ZONE_BANDS.go ? 'go' : r.rating >= ZONE_BANDS.risky ? 'risky' : 'avoid';
    return r;
  });
}

/** Several zones can reach 100 (one per lens): the best is the one that wins the most points. */
const better = (a: ZoneRating, b: ZoneRating) =>
  b.rating !== a.rating ? b.rating > a.rating : b.value.pointWinProb !== a.value.pointWinProb ? b.value.pointWinProb > a.value.pointWinProb : b.value.makeProb > a.value.makeProb;
export const bestZone = (ratings: ZoneRating[]) => ratings.reduce((a, b) => (better(a, b) ? b : a));
