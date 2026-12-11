/**
 * Target zones on the far half, for training placement at the level a player actually aims at.
 * Three grid sizes: Big (3 × 3 = 9), Medium (3 depths × 5 lanes = 15) and Fine (5 × 5 = 25). Lane
 * counts are odd so a middle lane sits on the centre service line.
 * A zone's value is the mean score of the heatmap cells inside it: aiming at a zone means the ball
 * lands somewhere in it, not on its best spot.
 */
import { COURT, type Vec2 } from '../courtGeometry';
import { HEATMAP_MODES, type CellResult, type HeatmapMode, type HeatmapResult } from '../heatmapCalculator';
import type { DrillGrade } from './scenarios';

export type ZoneGridId = 'big' | 'medium' | 'fine';
/** `${grid}:${row}-${col}`; row 0 is nearest the net, col 0 is on your left. */
export type ZoneId = string;

export interface Zone {
  id: ZoneId;
  grid: ZoneGridId;
  row: number;
  col: number;
  label: string;
  x0: number;
  x1: number;
  /** Distance from the net (far half, hitter frame: y > 0). */
  y0: number;
  y1: number;
  center: Vec2;
}

interface GridSpec {
  label: string;
  blurb: string;
  /** Depth edges from the net, metres. */
  depths: number[];
  depthWords: string[];
  laneWords: string[];
}

const L = COURT.halfLength;
const thirds = [0, L / 3, (2 * L) / 3, L];
const fifths = [0, L / 5, (2 * L) / 5, (3 * L) / 5, (4 * L) / 5, L];
/** Odd lane counts keep a middle lane centred on the centre service line. */
const FIVE_LANES = ['wide left', 'left', 'middle', 'right', 'wide right'];

export const ZONE_GRIDS: Record<ZoneGridId, GridSpec> = {
  big: {
    label: 'Big · 9',
    blurb: '3 depths × 3 lanes, each about 2.7 × 4 m: the size a club player can reliably hit.',
    depths: thirds,
    depthWords: ['Short', 'Mid-court', 'Deep'],
    laneWords: ['left', 'middle', 'right'],
  },
  medium: {
    label: 'Medium · 15',
    blurb: '3 depths × 5 lanes (about 1.6 m wide): corners, inside lanes and a middle lane on the centre line.',
    depths: thirds,
    depthWords: ['Short', 'Mid-court', 'Deep'],
    laneWords: FIVE_LANES,
  },
  fine: {
    label: 'Fine · 25',
    blurb: '5 depths × 5 lanes, about 1.6 × 2.4 m each: the middle row sits on the service line, the last row is the deep band.',
    depths: fifths,
    depthWords: ['Short', 'Mid-short', 'Service line', 'Mid-deep', 'Deep'],
    laneWords: FIVE_LANES,
  },
};
export const ZONE_GRID_ORDER: ZoneGridId[] = ['big', 'medium', 'fine'];

function build(grid: ZoneGridId): Zone[] {
  const g = ZONE_GRIDS[grid];
  const laneW = COURT.singlesWidth / g.laneWords.length;
  const out: Zone[] = [];
  for (let r = 0; r < g.depths.length - 1; r++) {
    for (let c = 0; c < g.laneWords.length; c++) {
      const x0 = -COURT.halfSinglesWidth + c * laneW;
      const y0 = g.depths[r]!;
      const y1 = g.depths[r + 1]!;
      out.push({
        id: `${grid}:${r}-${c}`,
        grid,
        row: r,
        col: c,
        label: `${g.depthWords[r]} ${g.laneWords[c]}`,
        x0,
        x1: x0 + laneW,
        y0,
        y1,
        center: { x: x0 + laneW / 2, y: (y0 + y1) / 2 },
      });
    }
  }
  return out;
}

const CACHE: Record<ZoneGridId, Zone[]> = { big: build('big'), medium: build('medium'), fine: build('fine') };
export const zonesFor = (grid: ZoneGridId): Zone[] => CACHE[grid];

const gridOf = (id: ZoneId): ZoneGridId => {
  const g = id.split(':')[0] as ZoneGridId;
  return g in CACHE ? g : 'big';
};
export const zoneById = (id: ZoneId): Zone => CACHE[gridOf(id)].find((z) => z.id === id)!;

export const zoneLabel = (z: Zone | ZoneId) => (typeof z === 'string' ? zoneById(z) : z).label;

/** The zone a far-half point falls in (null outside the singles court or on your half). */
export function zoneAt(p: Vec2, grid: ZoneGridId = 'big'): Zone | null {
  if (p.y <= 0 || p.y > COURT.halfLength || Math.abs(p.x) > COURT.halfSinglesWidth) return null;
  return CACHE[grid].find((z) => p.x >= z.x0 - 1e-6 && p.x <= z.x1 + 1e-6 && p.y >= z.y0 - 1e-6 && p.y <= z.y1 + 1e-6) ?? null;
}

const inZone = (z: Zone, c: CellResult) => {
  const { x, y } = c.cell.center;
  return x >= z.x0 && x < z.x1 + 1e-6 && y >= z.y0 && y < z.y1 + 1e-6;
};

/** The heatmap cells whose centres lie in a zone. */
export const cellsInZone = (hm: HeatmapResult, z: Zone): CellResult[] => hm.cells.filter((c) => inZone(z, c));

/**
 * The zone a point on YOUR half falls in, named from your side ("Deep left" = deep in your
 * backcourt, on your left). Your half mirrors the far-half grid across the net.
 */
export function nearZoneAt(p: Vec2, grid: ZoneGridId = 'big'): Zone | null {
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

export function zoneValues(hm: HeatmapResult, grid: ZoneGridId = 'big'): ZoneValue[] {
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
export function rateZones(maps: Partial<Record<HeatmapMode, HeatmapResult>>, grid: ZoneGridId = 'big'): ZoneRating[] {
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
