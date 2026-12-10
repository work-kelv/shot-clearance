/** Compare the shots that make sense for a ball and recommend one. */
import type { HeatmapResult, ScenarioInput } from './heatmapCalculator';
import { computeHeatmapFor, type CourtSide } from './perspective';
import type { ShotTypeId } from './shotModels';

export interface ShotOption {
  shot: ShotTypeId;
  heatmap: HeatmapResult;
}

export function evaluateOptions(
  base: Omit<ScenarioInput, 'shotType'>,
  shots: ShotTypeId[],
  side: CourtSide = 'near',
): ShotOption[] {
  return shots.map((shot) => ({ shot, heatmap: computeHeatmapFor(side, { ...base, shotType: shot }) }));
}

/** The option whose best target scores highest in the input's lens. */
export function bestOption(options: ShotOption[]): ShotOption {
  return options.reduce((a, b) => (b.heatmap.best.score > a.heatmap.best.score ? b : a));
}
