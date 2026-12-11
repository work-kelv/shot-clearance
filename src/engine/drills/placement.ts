/**
 * Placement trainer: you see the ball and your stroke, then pick a target zone (9, 12 or 20 of them). The heatmap engine
 * scores every target under the three lenses; your zone is rated against the best zone of whichever
 * lens suits it best (a deep safe ball and a sharp attacking angle can both be right).
 */
import type { Vec2 } from '../courtGeometry';
import { computeHeatmap, HEATMAP_MODES, type HeatmapMode, type HeatmapResult, type ScenarioInput } from '../heatmapCalculator';
import { DEFAULT_ZONE_GRID, bestZone, rateZones, zoneAt, type ZoneGridId, type ZoneRating } from './zones';
import { autoShot, type PlayerProfile, type ReceiverTraits, type ShotTypeId } from '../shotModels';
import { CONTACT_HEIGHT, footworkOf, incomingBall, opponentAt, type DrillGrade, type DrillScenario } from './scenarios';

export { opponentAt };

export { ZONE_BANDS as PLACEMENT_BANDS } from './zones';

export function drillStroke(s: DrillScenario): ShotTypeId {
  return autoShot({
    hitterY: s.contact.y,
    wing: s.wing,
    volleying: s.volley === true,
    heightM: CONTACT_HEIGHT[s.incoming.bounceHeight],
    footwork: footworkOf(s),
  });
}

export function placementInput(s: DrillScenario, you: PlayerProfile, opp: PlayerProfile, mode: HeatmapMode, traits?: ReceiverTraits): ScenarioInput {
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
    opponentTraits: traits,
  };
}

export type LensMaps = Record<HeatmapMode, HeatmapResult>;

/** `traits`: the opponent persona's weak spots (they change which zones are best). */
export function lensMaps(s: DrillScenario, you: PlayerProfile, opp: PlayerProfile, traits?: ReceiverTraits): LensMaps {
  const out = {} as LensMaps;
  for (const m of HEATMAP_MODES) out[m.id] = computeHeatmap(placementInput(s, you, opp, m.id, traits));
  return out;
}

export interface PlacementResult {
  grade: DrillGrade;
  /** 0–100 (best zone = 100) in the lens that rates your zone highest. */
  rating: number;
  lens: HeatmapMode;
  /** Your zone (null if you aimed outside the court). */
  zone: ZoneRating | null;
  best: ZoneRating;
  /** Every zone's rating, for the reveal. */
  zones: ZoneRating[];
}

/** Grade an aim point by the zone it falls in. */
export function gradePlacement(maps: LensMaps, pick: Vec2, grid: ZoneGridId = DEFAULT_ZONE_GRID): PlacementResult {
  const zones = rateZones(maps, grid);
  const best = bestZone(zones);
  const z = zoneAt(pick, grid);
  const mine = z ? zones.find((r) => r.zone.id === z.id)! : null;
  return { grade: mine?.grade ?? 'avoid', rating: mine?.rating ?? 0, lens: mine?.lens ?? best.lens, zone: mine, best, zones };
}
