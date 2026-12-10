/**
 * Symmetric evaluation. The scoring engine always reasons from the near half (hitter at y < 0).
 * To evaluate a far-half hitter, rotate the court 180° — (x, y) → (−x, −y). A rotation (unlike a
 * mirror) keeps handedness intact, so profiles carry over unchanged.
 */
import type { Vec2 } from './courtGeometry';
import { computeHeatmap, type CellResult, type HeatmapResult, type ScenarioInput } from './heatmapCalculator';

export type CourtSide = 'near' | 'far';

export const rotate = (p: Vec2): Vec2 => ({ x: -p.x, y: -p.y });

/** Express world points in the hitter's frame (identity for the near side). */
export const toHitterFrame = (p: Vec2, side: CourtSide): Vec2 => (side === 'near' ? p : rotate(p));
/** …and back to world coordinates (rotation is its own inverse). */
export const toWorld = toHitterFrame;

/** Heatmap for a hitter on either side. Input points are in world coordinates; results stay in the hitter's frame. */
export function computeHeatmapFor(side: CourtSide, input: ScenarioInput): HeatmapResult {
  if (side === 'near') return computeHeatmap(input);
  return computeHeatmap({
    ...input,
    hitter: rotate(input.hitter),
    partner: rotate(input.partner),
    opponents: input.opponents.map(rotate),
  });
}

/** Key points of a cell result in world coordinates. */
export function worldPoints(r: CellResult, side: CourtSide) {
  const w = (p: Vec2) => toWorld(p, side);
  return {
    target: w(r.cell.center),
    intercept: w(r.metrics.interceptPoint),
    recovery: w(r.metrics.recoverySpot),
    netCrossing: w(r.metrics.netCrossing),
  };
}
