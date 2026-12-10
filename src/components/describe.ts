/** Plain-language descriptions for the coach view. */
import { COURT, type Vec2 } from '../engine/courtGeometry';
import type { CellResult } from '../engine/heatmapCalculator';

export function depthWord(y: number): string {
  const inside = COURT.halfLength - Math.abs(y);
  if (inside < 2.5) return 'deep';
  if (Math.abs(y) < COURT.serviceLineDepth) return 'short';
  return 'mid-depth';
}

/** "Crosscourt, deep (1.7 m inside the baseline)" */
export function targetPhrase(r: CellResult): string {
  const y = r.cell.center.y;
  return `${r.metrics.directionLabel}, ${depthWord(y)} (${(COURT.halfLength - Math.abs(y)).toFixed(1)} m inside the baseline)`;
}

/** Near-half spot → "0.4 m right of centre, 0.4 m behind the baseline" */
export function spotPhrase(p: Vec2): string {
  const side = Math.abs(p.x) < 0.2 ? 'on the centre line' : `${Math.abs(p.x).toFixed(1)} m ${p.x > 0 ? 'right' : 'left'} of centre`;
  const toBaseline = Math.abs(p.y) - COURT.halfLength;
  const depth =
    Math.abs(toBaseline) < 0.25
      ? 'on the baseline'
      : toBaseline > 0
        ? `${toBaseline.toFixed(1)} m behind the baseline`
        : Math.abs(p.y) < COURT.serviceLineDepth
          ? `${Math.abs(p.y).toFixed(1)} m from the net`
          : `${(-toBaseline).toFixed(1)} m inside the baseline`;
  return `${side}, ${depth}`;
}
