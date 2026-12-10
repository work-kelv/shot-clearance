/**
 * Placement trainer: you see the ball and your stroke, then pick a target. The heatmap engine scores
 * every target under the three lenses; your pick is rated against the best target of whichever lens
 * suits it best (a deep safe ball and a sharp attacking angle can both be right).
 */
import { cellIdAt, type Vec2 } from '../courtGeometry';
import { computeHeatmap, HEATMAP_MODES, type CellResult, type HeatmapMode, type HeatmapResult, type ScenarioInput } from '../heatmapCalculator';
import { autoShot, type PlayerProfile, type ShotTypeId } from '../shotModels';
import { CONTACT_HEIGHT, footworkOf, incomingBall, isServe, type DrillGrade, type DrillScenario } from './scenarios';

/** Score bands (0–100, scaled so the best target is 100): Go ≥ 80, Risky 55–79, Avoid < 55. */
export const PLACEMENT_BANDS = { go: 80, risky: 55 };

export function drillStroke(s: DrillScenario): ShotTypeId {
  return autoShot({
    hitterY: s.contact.y,
    wing: s.wing,
    volleying: s.volley === true,
    heightM: CONTACT_HEIGHT[s.incoming.bounceHeight],
    footwork: footworkOf(s),
  });
}

/** Where the opponent is when your shot arrives: a server stays back, a rally hitter recovers toward the middle. */
export function opponentAt(s: DrillScenario): Vec2 {
  const o = s.incoming.origin;
  if (isServe(s)) return { x: o.x, y: Math.max(11.6, o.y - 0.3) };
  return { x: o.x * 0.55, y: Math.max(11.4, o.y) };
}

export function placementInput(s: DrillScenario, you: PlayerProfile, opp: PlayerProfile, mode: HeatmapMode): ScenarioInput {
  return {
    format: 'singles',
    hitter: s.contact,
    partner: { x: -2.3, y: -3.3 }, // ignored in singles
    opponents: [opponentAt(s)],
    shotType: drillStroke(s),
    mode,
    hitterProfile: you,
    opponentProfiles: [opp],
    incoming: incomingBall(s),
    footwork: footworkOf(s),
  };
}

export type LensMaps = Record<HeatmapMode, HeatmapResult>;

export function lensMaps(s: DrillScenario, you: PlayerProfile, opp: PlayerProfile): LensMaps {
  const out = {} as LensMaps;
  for (const m of HEATMAP_MODES) out[m.id] = computeHeatmap(placementInput(s, you, opp, m.id));
  return out;
}

export interface PlacementResult {
  grade: DrillGrade;
  /** 0–100 (best target = 100) in the lens that rates your pick highest. */
  rating: number;
  lens: HeatmapMode;
  /** Your target's cell in that lens (null if you picked outside the court). */
  cell: CellResult | null;
  best: CellResult;
}

export function gradePlacement(maps: LensMaps, pick: Vec2): PlacementResult {
  const id = cellIdAt(pick, 'singles');
  let top: PlacementResult | null = null;
  for (const m of HEATMAP_MODES) {
    const hm = maps[m.id];
    const cell = id ? (hm.byId.get(id) ?? null) : null;
    // Rescale this lens so its worst target is 0 and its best is 100, then square it so only
    // targets close to the best earn a Go (about a quarter of the court in a typical drill).
    const lo = hm.cells.reduce((m, c) => Math.min(m, c.score), 100);
    const f = cell ? Math.max(0, (cell.score - lo) / Math.max(1, hm.best.score - lo)) : 0;
    const rating = Math.round(100 * f * f);
    // A ball that misses too often is never a Go, whatever the lens.
    const capped = cell && cell.metrics.makeProb < 0.5 ? Math.min(rating, PLACEMENT_BANDS.risky - 1) : rating;
    if (!top || capped > top.rating) top = { grade: 'avoid', rating: capped, lens: m.id, cell, best: hm.best };
  }
  const r = top!;
  r.grade = r.rating >= PLACEMENT_BANDS.go ? 'go' : r.rating >= PLACEMENT_BANDS.risky ? 'risky' : 'avoid';
  return r;
}
