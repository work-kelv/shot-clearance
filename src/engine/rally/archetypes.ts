/**
 * Opponent playing styles. Each one uses the same engine as you; the style only changes which lens
 * they pick targets with, how loosely, which shots they favour, and where they recover to.
 */
import type { HeatmapMode } from '../heatmapCalculator';
import type { ReceiverTraits, ShotTypeId } from '../shotModels';

export type Archetype =
  | 'all-court'
  | 'pusher'
  | 'baserunner'
  | 'moonballer'
  | 'counterpuncher'
  | 'big-hitter'
  | 'serve-volleyer'
  | 'net-rusher';

export interface ArchetypeSpec {
  label: string;
  /** Short name for chips. */
  short: string;
  blurb: string;
  /** How to beat them: the placement plan the persona trains. */
  plan: string;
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
  /** Follows their serve in to volley. */
  serveVolley?: boolean;
  /** Multiplies their chance of missing (below 1 = steadier, above 1 = more errors). */
  missScale?: number;
  /** Shape of their rally ball: pace, a higher arc (peak height, m) and a taller bounce. */
  ball?: { paceScale?: number; arcPeakM?: number; bounceScale?: number };
  /** How they move and which balls they dislike when receiving. */
  traits: ReceiverTraits;
}

export const ARCHETYPES: Record<Archetype, ArchetypeSpec> = {
  'all-court': {
    label: 'All-court',
    short: 'All-court',
    blurb: 'Plays the percentages for winning the point. No strong habits.',
    plan: 'No single weakness. Build the point with depth, move them corner to corner, and attack the first short ball.',
    lens: () => 'expected-value',
    temperatureScale: 1,
    shotBias: {},
    recoverDepthM: 0,
    rushesNet: false,
    traits: { speedFactor: 1, lowPenalty: 0, highPenalty: 0, backhandPenalty: 0, shortPenalty: 0, note: '' },
  },
  baserunner: {
    label: 'Baseline Grinder',
    short: 'Grinder',
    blurb: 'Heavy topspin forehands from behind the baseline. Grinds long rallies and rarely comes in.',
    plan: 'Keep the ball low: skidding slices and flat drives below their knees take the sting out of the topspin. Short low slices drag them off their baseline.',
    lens: () => 'expected-value',
    temperatureScale: 0.9,
    shotBias: { forehand: 4, backhand: 2, 'backhand-slice': -4, approach: -4 },
    recoverDepthM: 0.5,
    rushesNet: false,
    missScale: 0.9,
    ball: { bounceScale: 1.15 },
    traits: { speedFactor: 0.94, lowPenalty: 0.3, highPenalty: 0, backhandPenalty: 0.04, shortPenalty: 0.05, note: 'struggles with low, skidding balls' },
  },
  pusher: {
    label: 'Consistent Pusher',
    short: 'Pusher',
    blurb: 'Big margins, deep and safe, slices backhands and lives behind the baseline. Makes you hit one more ball.',
    plan: "Don't try to out-steady them from the baseline. Draw them forward with short balls and angles, then pass or play behind them.",
    lens: () => 'high-percentage',
    temperatureScale: 0.8,
    shotBias: { 'backhand-slice': 5, approach: -6 },
    recoverDepthM: 0.9,
    rushesNet: false,
    missScale: 0.75,
    ball: { paceScale: 0.9 },
    traits: { speedFactor: 1.08, lowPenalty: 0.04, highPenalty: 0, backhandPenalty: 0, shortPenalty: 0.32, note: 'is quick but hates being drawn forward to short balls' },
  },
  moonballer: {
    label: 'Moonballer',
    short: 'Moonballer',
    blurb: 'Slow, very high, heavy loops that bounce over your shoulder. Stands far back and almost never misses.',
    plan: 'Move in and take the high ball early, on the rise or out of the air. Then hit short and low: they stand 3–4 m behind the baseline and hate coming forward.',
    lens: () => 'high-percentage',
    temperatureScale: 0.7,
    shotBias: { forehand: 3, 'backhand-slice': -2, approach: -8 },
    recoverDepthM: 1.7,
    rushesNet: false,
    missScale: 0.6,
    ball: { paceScale: 0.68, arcPeakM: 4.3, bounceScale: 1.55 },
    traits: { speedFactor: 0.98, lowPenalty: 0.22, highPenalty: 0, backhandPenalty: 0.05, shortPenalty: 0.34, note: 'lives far behind the baseline: hates low balls and being pulled forward' },
  },
  counterpuncher: {
    label: 'Flat Counterpuncher',
    short: 'Counterpuncher',
    blurb: 'Steady against slow balls, but uses your pace and goes for it when you hit hard.',
    plan: "Don't feed them pace. Mix in high, heavy topspin and slower deep balls so they have to create the pace themselves.",
    lens: (kmh) => (kmh >= 100 ? 'aggressive' : 'expected-value'),
    temperatureScale: 1,
    shotBias: { 'backhand-slice': -3 },
    recoverDepthM: 0.2,
    rushesNet: false,
    traits: { speedFactor: 1.05, lowPenalty: 0, highPenalty: 0.32, backhandPenalty: 0, shortPenalty: 0, note: 'is uncomfortable with high, heavy topspin' },
  },
  'big-hitter': {
    label: 'First-Strike Big Hitter',
    short: 'Big hitter',
    blurb: 'Goes for winners early with a big flat forehand. Fast, low balls, but plenty of errors.',
    plan: 'Neutralise first: deep through the middle takes away their angles. Then move them, especially to the backhand: they are slower on the run.',
    lens: () => 'aggressive',
    temperatureScale: 0.9,
    shotBias: { forehand: 5, 'backhand-slice': -6 },
    recoverDepthM: 0.1,
    rushesNet: false,
    ball: { paceScale: 1.15, bounceScale: 0.9 },
    traits: { speedFactor: 0.92, lowPenalty: 0.08, highPenalty: 0.14, backhandPenalty: 0.14, shortPenalty: 0, note: 'is slower around the court and weaker on the backhand' },
  },
  'serve-volleyer': {
    label: 'Serve & Volleyer',
    short: 'Serve & volley',
    blurb: 'Follows every serve to the net and attacks short balls. Volleys well when the ball sits up.',
    plan: 'Return low at their feet as they come in, and pass once they are close. Against a net player, short and low beats deep and high; lob only when they are tight to the net.',
    lens: () => 'expected-value',
    temperatureScale: 1,
    shotBias: { approach: 12, volley: 4 },
    recoverDepthM: 0,
    rushesNet: true,
    serveVolley: true,
    traits: { speedFactor: 1, lowPenalty: 0.32, highPenalty: 0.05, backhandPenalty: 0.12, shortPenalty: 0, note: 'is weak on low balls at the feet and on the backhand volley' },
  },
  'net-rusher': {
    label: 'Net Rusher',
    short: 'Net rusher',
    blurb: 'Attacks short balls, approaches and closes the net. Pass or lob them early.',
    plan: 'Keep your rally balls deep so they cannot approach. When they do come in, pass to the backhand or dip it at their feet.',
    lens: () => 'expected-value',
    temperatureScale: 1,
    shotBias: { approach: 10, volley: 3 },
    recoverDepthM: 0,
    rushesNet: true,
    traits: { speedFactor: 1, lowPenalty: 0.2, highPenalty: 0, backhandPenalty: 0.14, shortPenalty: 0, note: 'is weaker on the backhand and on low balls at the feet' },
  },
};

export const ARCHETYPE_ORDER: Archetype[] = ['all-court', 'baserunner', 'pusher', 'moonballer', 'counterpuncher', 'big-hitter', 'serve-volleyer', 'net-rusher'];
