/**
 * Opponent playing styles. Each one uses the same engine as you; the style only changes which lens
 * they pick targets with, how loosely, which shots they favour, and where they recover to.
 */
import type { HeatmapMode } from '../heatmapCalculator';
import type { ReceiverTraits, ShotTypeId } from '../shotModels';

export type Archetype = 'all-court' | 'pusher' | 'baserunner' | 'counterpuncher' | 'net-rusher';

export interface ArchetypeSpec {
  label: string;
  blurb: string;
  /** Lens for a ball arriving at this speed (km/h). */
  lens: (incomingKmh: number) => HeatmapMode;
  /** Multiplies the difficulty's target-picking temperature (lower = sticks closer to their best). */
  temperatureScale: number;
  /** Score bonus (0–100 scale) for favoured shots when they're available. */
  shotBias: Partial<Record<ShotTypeId, number>>;
  /** Metres further back (+) than the engine's recovery spot. */
  recoverDepthM: number;
  /** Comes to the net behind short balls and approaches. */
  rushesNet: boolean;
  /** How they move and which balls they dislike when receiving. */
  traits: ReceiverTraits;
}

export const ARCHETYPES: Record<Archetype, ArchetypeSpec> = {
  'all-court': {
    label: 'All-court',
    blurb: 'Plays the percentages for winning the point. No strong habits.',
    lens: () => 'expected-value',
    temperatureScale: 1,
    shotBias: {},
    recoverDepthM: 0,
    rushesNet: false,
    traits: { speedFactor: 1, lowPenalty: 0, highPenalty: 0, backhandPenalty: 0, shortPenalty: 0, note: '' },
  },
  pusher: {
    label: 'Consistent Pusher',
    blurb: 'Big margins, deep and safe, slices backhands and lives behind the baseline. Makes you hit one more ball.',
    lens: () => 'high-percentage',
    temperatureScale: 0.8,
    shotBias: { 'backhand-slice': 5, approach: -6 },
    recoverDepthM: 0.9,
    rushesNet: false,
    traits: { speedFactor: 1.08, lowPenalty: 0.04, highPenalty: 0, backhandPenalty: 0, shortPenalty: 0.32, note: 'is quick but hates being drawn forward to short balls' },
  },
  baserunner: {
    label: 'Heavy Baserunner',
    blurb: 'Heavy topspin forehands from the baseline, plays for the point but rarely comes in.',
    lens: () => 'expected-value',
    temperatureScale: 0.9,
    shotBias: { forehand: 4, backhand: 2, 'backhand-slice': -4, approach: -4 },
    recoverDepthM: 0.5,
    rushesNet: false,
    traits: { speedFactor: 0.94, lowPenalty: 0.3, highPenalty: 0, backhandPenalty: 0.04, shortPenalty: 0.05, note: 'struggles with low, skidding balls' },
  },
  counterpuncher: {
    label: 'Flat Counterpuncher',
    blurb: 'Steady against slow balls, but uses your pace and goes for it when you hit hard.',
    lens: (kmh) => (kmh >= 100 ? 'aggressive' : 'expected-value'),
    temperatureScale: 1,
    shotBias: { 'backhand-slice': -3 },
    recoverDepthM: 0.2,
    rushesNet: false,
    traits: { speedFactor: 1.05, lowPenalty: 0, highPenalty: 0.32, backhandPenalty: 0, shortPenalty: 0, note: 'is uncomfortable with high, heavy topspin' },
  },
  'net-rusher': {
    label: 'Net Rusher',
    blurb: 'Attacks short balls, approaches and closes the net. Pass or lob them early.',
    lens: () => 'expected-value',
    temperatureScale: 1,
    shotBias: { approach: 10, volley: 3 },
    recoverDepthM: 0,
    rushesNet: true,
    traits: { speedFactor: 1, lowPenalty: 0.2, highPenalty: 0, backhandPenalty: 0.14, shortPenalty: 0, note: 'is weaker on the backhand and on low balls at the feet' },
  },
};

export const ARCHETYPE_ORDER: Archetype[] = ['all-court', 'pusher', 'baserunner', 'counterpuncher', 'net-rusher'];
