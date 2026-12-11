/**
 * Tactical trainer drills: one curated situation each, shared by the Positioning, Placement and
 * Shot Selection trainers. World coordinates (metres, net at y = 0, you on the near half y < 0),
 * written for a right-hander; `orient` mirrors them for a left-hander so "forehand" stays true.
 */
import type { Vec2 } from '../courtGeometry';
import type { Footwork, IncomingBall, PlayerProfile, SpinKind, Wing } from '../shotModels';
import { serverPosition, type ServeSide } from '../rally/serve';

export type DrillCategory = 'returns' | 'defense' | 'neutral';
export const CATEGORY_LABEL: Record<DrillCategory, string> = {
  returns: 'Returns',
  defense: 'Baseline defence',
  neutral: 'Neutral & attack',
};
export const CATEGORY_ORDER: DrillCategory[] = ['returns', 'defense', 'neutral'];

export type IncomingShotType = 'topspin' | 'slice' | 'flat' | '1st-serve' | '2nd-serve';
export const SHOT_TYPE_LABEL: Record<IncomingShotType, string> = {
  topspin: 'Topspin',
  slice: 'Slice',
  flat: 'Flat',
  '1st-serve': '1st serve',
  '2nd-serve': '2nd serve',
};
export type BounceHeight = 'low' | 'waist' | 'high';
export const BOUNCE_LABEL: Record<BounceHeight, string> = { low: 'Ankle / low', waist: 'Waist', high: 'Shoulder / high' };
export type TimePressure = 'plenty' | 'normal' | 'rushed' | 'jammed';
export const PRESSURE_LABEL: Record<TimePressure, string> = { plenty: 'Plenty of time', normal: 'Normal', rushed: 'Rushed', jammed: 'Jammed' };
export type Balance = 'balanced' | 'stretched' | 'jammed' | 'stepping-in' | 'backpedaling';
export const BALANCE_LABEL: Record<Balance, string> = {
  balanced: 'Balanced',
  stretched: 'Stretched wide',
  jammed: 'Jammed',
  'stepping-in': 'Stepping in',
  backpedaling: 'Backpedalling',
};

/** The stroke intents of the Shot Selection trainer (the lob only against a net player). */
export type Intent = 'drive' | 'slice' | 'block' | 'loop' | 'approach' | 'lob';
export const INTENT_LABEL: Record<Intent, string> = {
  drive: 'Topspin Drive',
  slice: 'Defensive Slice',
  block: 'Compact Chip / Block',
  loop: 'High Heavy Loop',
  approach: 'Approach Shot',
  lob: 'Topspin Lob',
};
/** Cards are always shown in this order, so position never hints at the answer. */
export const INTENT_ORDER: Intent[] = ['drive', 'slice', 'block', 'loop', 'approach', 'lob'];
export const cardsOf = (s: DrillScenario): Intent[] => INTENT_ORDER.filter((k) => s.cards[k] !== undefined);

export const INTENT_BLURB: Record<Intent, string> = {
  drive: 'Full swing, net clearance about 1 m, deep.',
  slice: 'Under the ball, low and skidding, buys time.',
  block: 'Short backswing, use their pace, aim middle-deep.',
  loop: 'High over the net, heavy and deep, resets the point.',
  approach: 'Hit through it and follow it to the net.',
  lob: 'Up over their racquet, lands deep behind them.',
};

export type DrillGrade = 'go' | 'risky' | 'avoid';

export interface IncomingState {
  /** Where the opponent strikes the ball. */
  origin: Vec2;
  /** Where it bounces on your side (for a volley: where it would land). */
  landingSpot: Vec2;
  shotType: IncomingShotType;
  paceKmh: number;
  bounceHeight: BounceHeight;
  timePressure: TimePressure;
}

export interface DrillScenario {
  id: string;
  title: string;
  category: DrillCategory;
  /** One-line situation shown before you commit. */
  prompt: string;
  /** Where you meet the ball (Placement and Shot Selection). */
  contact: Vec2;
  wing: Wing;
  balance: Balance;
  /** True when you meet it out of the air at the net. */
  volley?: boolean;
  /** Where the opponent is when your shot arrives, if not near where they hit from (e.g. closing the net). */
  oppAt?: Vec2;
  /** Serve returns: which court you return from. */
  serveSide?: ServeSide;
  incoming: IncomingState;
  /** Shot Selection: the four cards and their grades. */
  cards: Partial<Record<Intent, DrillGrade>>;
  coach: { positioning: string; placement: string; selection: string };
  /** Set on generated variations. */
  random?: boolean;
}

// ── Helpers shared by the trainers ───────────────────────────────────────────
export const CONTACT_HEIGHT: Record<BounceHeight, number> = { low: 0.45, waist: 0.95, high: 1.55 };

const SPIN: Record<IncomingShotType, SpinKind> = {
  topspin: 'topspin',
  slice: 'backspin',
  flat: 'flat',
  '1st-serve': 'flat',
  '2nd-serve': 'topspin',
};

export function incomingBall(s: DrillScenario): IncomingBall {
  return { speedKmh: s.incoming.paceKmh, spin: SPIN[s.incoming.shotType], heightM: CONTACT_HEIGHT[s.incoming.bounceHeight] };
}

const FOOTWORK: Record<Balance, Footwork> = {
  balanced: 'set',
  stretched: 'stretched',
  jammed: 'jammed',
  'stepping-in': 'moving-forward',
  backpedaling: 'backpedaling',
};
export const footworkOf = (s: DrillScenario): Footwork => FOOTWORK[s.balance];

export const isServe = (s: DrillScenario) => s.incoming.shotType === '1st-serve' || s.incoming.shotType === '2nd-serve';

/** Where the opponent is when your shot arrives: a server stays back, a rally hitter recovers toward the middle. */
export function opponentAt(s: DrillScenario): Vec2 {
  if (s.oppAt) return s.oppAt;
  const o = s.incoming.origin;
  if (isServe(s)) return { x: o.x, y: Math.max(11.6, o.y - 0.3) };
  return { x: o.x * 0.55, y: Math.max(11.4, o.y) };
}

export type OppZone = 'net' | 'no-mans-land' | 'baseline' | 'deep';
export const OPP_ZONE_LABEL: Record<OppZone, string> = {
  net: 'Opponent at the net',
  'no-mans-land': "Opponent in no man's land",
  baseline: 'Opponent on the baseline',
  deep: 'Opponent deep behind the baseline',
};
/** Service boxes = at the net; from the service line to about a metre inside the baseline = no man's land. */
export function oppZone(s: DrillScenario): OppZone {
  const y = opponentAt(s).y;
  if (y < 5.6) return 'net';
  if (y < 10.6) return 'no-mans-land';
  if (y > 13.3) return 'deep';
  return 'baseline';
}

/** "1st serve · 180 km/h · waist high" */
export function incomingBadge(s: DrillScenario): string {
  const i = s.incoming;
  return `${SHOT_TYPE_LABEL[i.shotType]} · ${i.paceKmh} km/h · ${BOUNCE_LABEL[i.bounceHeight].toLowerCase()}`;
}

/** Mirror a right-hander's drill for a left-hander (keeps every forehand a forehand). */
export function orient(s: DrillScenario, you: PlayerProfile): DrillScenario {
  if (you.hand === 'right') return s;
  const m = (p: Vec2): Vec2 => ({ x: -p.x, y: p.y });
  const side: ServeSide | undefined = s.serveSide && (s.serveSide === 'deuce' ? 'ad' : 'deuce');
  return {
    ...s,
    contact: m(s.contact),
    serveSide: side,
    oppAt: s.oppAt && m(s.oppAt),
    incoming: { ...s.incoming, origin: m(s.incoming.origin), landingSpot: m(s.incoming.landingSpot) },
  };
}

// ── The curated drills (right-hander vs right-hander) ─────────────────────
const SRV_DEUCE = serverPosition('deuce');
const SRV_AD = serverPosition('ad');

export const SCENARIOS: DrillScenario[] = [
  // Returns
  {
    id: 'ret-1st-wide',
    title: '1st serve wide to your forehand',
    category: 'returns',
    serveSide: 'deuce',
    prompt: 'Big first serve, swinging out wide to your forehand in the deuce court.',
    contact: { x: 4.7, y: -11.6 },
    wing: 'forehand',
    balance: 'stretched',
    incoming: { origin: SRV_DEUCE, landingSpot: { x: 3.65, y: -5.4 }, shotType: '1st-serve', paceKmh: 180, bounceHeight: 'waist', timePressure: 'rushed' },
    cards: { block: 'go', slice: 'risky', drive: 'avoid', loop: 'avoid' },
    coach: {
      positioning: 'Split the wide and T serves and stand well back against a big first serve: the extra metre buys the time you need to reach the wide one.',
      placement: 'Off a big wide serve, block it back through the middle, past the service line. Going for the line from out there is a low-percentage gamble.',
      selection: 'Stretched and rushed by pace: shorten the swing and block it. Their pace does the work.',
    },
  },
  {
    id: 'ret-1st-body',
    title: '1st serve into the body',
    category: 'returns',
    serveSide: 'deuce',
    prompt: 'Hard first serve straight at your hips.',
    contact: { x: 2.5, y: -12.2 },
    wing: 'backhand',
    balance: 'jammed',
    incoming: { origin: SRV_DEUCE, landingSpot: { x: 2.4, y: -5.3 }, shotType: '1st-serve', paceKmh: 170, bounceHeight: 'waist', timePressure: 'jammed' },
    cards: { block: 'go', slice: 'risky', drive: 'avoid', loop: 'avoid' },
    coach: {
      positioning: 'Stand on the line that splits the wide and T serves, and step back against pace: a body serve hurts most when you are too close.',
      placement: 'Jammed by a body serve, just get it back central, past the service line. Make them play one more ball.',
      selection: 'Jammed with no room to swing: a compact block is the only stroke you can control.',
    },
  },
  {
    id: 'ret-1st-t',
    title: '1st serve down the T',
    category: 'returns',
    serveSide: 'ad',
    prompt: 'Flat first serve down the T in the ad court, toward your forehand.',
    contact: { x: -0.9, y: -12.7 },
    wing: 'forehand',
    balance: 'balanced',
    incoming: { origin: SRV_AD, landingSpot: { x: -0.35, y: -5.85 }, shotType: '1st-serve', paceKmh: 165, bounceHeight: 'waist', timePressure: 'rushed' },
    cards: { block: 'go', drive: 'risky', loop: 'avoid', approach: 'avoid' },
    coach: {
      positioning: 'The T serve is the shortest path past you: split the two serve lines, not the box, and give yourself depth against pace.',
      placement: 'A T serve comes from the middle, so there is little angle to use. Return through the middle, past the service line and get back into the point.',
      selection: 'Even balanced, a first serve this fast rushes a full swing. A compact block keeps you in the point.',
    },
  },
  {
    id: 'ret-2nd-kick',
    title: '2nd serve kick high to your backhand',
    category: 'returns',
    serveSide: 'ad',
    prompt: 'Second serve kicking up high to your backhand in the ad court.',
    contact: { x: -4.0, y: -13.3 },
    wing: 'backhand',
    balance: 'balanced',
    incoming: { origin: SRV_AD, landingSpot: { x: -3.3, y: -5.6 }, shotType: '2nd-serve', paceKmh: 135, bounceHeight: 'high', timePressure: 'normal' },
    cards: { loop: 'go', slice: 'risky', drive: 'risky', approach: 'avoid' },
    coach: {
      positioning: 'Against a kicker, step back and let it come down into your strike zone, still on the line that splits the wide and T serves.',
      placement: 'From deep behind the baseline, go high through the middle, well past the service line: the most margin, and deep enough to stop them attacking.',
      selection: 'Deep behind the baseline on a high ball: answer with height and spin. A heavy loop is safe and stops them stepping in.',
    },
  },
  {
    id: 'ret-2nd-fh',
    title: 'Soft 2nd serve to your forehand',
    category: 'returns',
    serveSide: 'deuce',
    prompt: 'Gentle second serve sitting up in the middle of the deuce box.',
    contact: { x: 2.6, y: -10.9 },
    wing: 'forehand',
    balance: 'stepping-in',
    incoming: { origin: SRV_DEUCE, landingSpot: { x: 2.0, y: -5.2 }, shotType: '2nd-serve', paceKmh: 125, bounceHeight: 'waist', timePressure: 'plenty' },
    cards: { drive: 'go', approach: 'risky', loop: 'risky', block: 'avoid' },
    coach: {
      positioning: 'Against a soft second serve, step in a metre: take it earlier, take time away from them, and get the first strike.',
      placement: 'A sitter on your forehand: attack their backhand corner with margin. You have time, so make them pay for the weak serve.',
      selection: 'Balanced, stepping in, waist high: this is a ball to drive. Blocking it wastes the gift.',
    },
  },
  {
    id: 'ret-1st-slice-wide',
    title: '1st serve slice wide to your backhand',
    category: 'returns',
    serveSide: 'ad',
    prompt: 'Slice first serve skidding low and wide to your backhand.',
    contact: { x: -4.8, y: -11.6 },
    wing: 'backhand',
    balance: 'stretched',
    incoming: { origin: SRV_AD, landingSpot: { x: -3.65, y: -5.4 }, shotType: '1st-serve', paceKmh: 160, bounceHeight: 'low', timePressure: 'rushed' },
    cards: { slice: 'go', block: 'risky', drive: 'avoid', loop: 'avoid' },
    coach: {
      positioning: 'Split the wide and T serves, a little back for pace. The slice wide tempts you to cheat over; do not leave the T open.',
      placement: 'Stretched wide and low, slice it back through the middle, past the service line. It gives you the most margin and the most time to recover.',
      selection: 'Stretched wide and low: slice it. You cannot get under a low ball with topspin from out there.',
    },
  },

  // Baseline defence
  {
    id: 'def-stretched-bh',
    title: 'Stretched wide on the two-handed backhand',
    category: 'defense',
    prompt: 'Their crosscourt backhand drags you off the court, low and wide on your backhand.',
    contact: { x: -5.2, y: -11.9 },
    wing: 'backhand',
    balance: 'stretched',
    incoming: { origin: { x: 2.8, y: 12.0 }, landingSpot: { x: -3.7, y: -9.4 }, shotType: 'topspin', paceKmh: 105, bounceHeight: 'low', timePressure: 'rushed' },
    cards: { slice: 'go', block: 'risky', drive: 'avoid', loop: 'avoid' },
    coach: {
      positioning: 'Cover the line and the crosscourt equally: stand on the bisector of their two replies, not in the middle of the court.',
      placement: 'From out wide, send it back through the middle, past the service line with margin. It buys you time to recover and takes away their angles.',
      selection: 'Stretched wide and low on a two-hander: let go with one hand and slice. It reaches further and stays low.',
    },
  },
  {
    id: 'def-jammed',
    title: 'Jammed at the hips',
    category: 'defense',
    prompt: 'A flat, hard ball comes straight at your hips.',
    contact: { x: 1.5, y: -12.4 },
    wing: 'forehand',
    balance: 'jammed',
    incoming: { origin: { x: -1.5, y: 11.8 }, landingSpot: { x: 1.3, y: -10.6 }, shotType: 'flat', paceKmh: 120, bounceHeight: 'waist', timePressure: 'jammed' },
    cards: { block: 'go', drive: 'risky', slice: 'risky', loop: 'avoid' },
    coach: {
      positioning: 'Against flat pace, stand on the bisector a step deeper: that gap is what stops balls landing at your hips.',
      placement: 'Jammed, aim big and through the middle, past the service line. Anything near the lines needs a full swing you do not have.',
      selection: 'No room to swing: block it. A compact stroke turns their pace into depth.',
    },
  },
  {
    id: 'def-heavy-high',
    title: 'Heavy high topspin deep to your backhand',
    category: 'defense',
    prompt: 'A heavy, looping topspin kicks up above your shoulder on your backhand.',
    contact: { x: -2.8, y: -13.8 },
    wing: 'backhand',
    balance: 'balanced',
    incoming: { origin: { x: -2.6, y: 12.6 }, landingSpot: { x: -2.4, y: -10.9 }, shotType: 'topspin', paceKmh: 100, bounceHeight: 'high', timePressure: 'normal' },
    cards: { loop: 'go', slice: 'risky', drive: 'risky', approach: 'avoid' },
    coach: {
      positioning: 'Step back against heavy topspin so you meet it as it drops, on the bisector of their two replies.',
      placement: 'From deep, loop it high through the middle, well past the service line. Height gives you margin and pins them back too.',
      selection: 'Deep behind the baseline: answer with height. A heavy loop resets the rally without risk.',
    },
  },
  {
    id: 'def-low-slice-fh',
    title: 'Low skidding slice wide to your forehand',
    category: 'defense',
    prompt: 'A backhand slice skids low and wide to your forehand.',
    contact: { x: 4.6, y: -11.4 },
    wing: 'forehand',
    balance: 'stretched',
    incoming: { origin: { x: 2.6, y: 11.8 }, landingSpot: { x: 3.3, y: -9.6 }, shotType: 'slice', paceKmh: 80, bounceHeight: 'low', timePressure: 'normal' },
    cards: { slice: 'go', drive: 'risky', loop: 'avoid', approach: 'avoid' },
    coach: {
      positioning: 'Slice stays low and skids: step in to the baseline so it does not die below your knees.',
      placement: 'Stretched and low, slice it back through the middle, past the service line. From out wide, a crosscourt slice floats into their strike zone.',
      selection: 'Stretched wide and low: slice it. Lifting a low ball on the run is where errors come from.',
    },
  },
  {
    id: 'def-low-slice-bh',
    title: 'Low slice deep to your backhand',
    category: 'defense',
    prompt: 'A low, floating slice lands deep in your backhand corner. You have time.',
    contact: { x: -3.1, y: -12.3 },
    wing: 'backhand',
    balance: 'balanced',
    incoming: { origin: { x: 2.6, y: 11.8 }, landingSpot: { x: -2.8, y: -10.2 }, shotType: 'slice', paceKmh: 75, bounceHeight: 'low', timePressure: 'plenty' },
    cards: { slice: 'go', drive: 'risky', loop: 'risky', approach: 'avoid' },
    coach: {
      positioning: 'Step in against slice: the ball loses height and pace, so meet it before it dies.',
      placement: 'A low ball has no height to hit down from. Keep it deep crosscourt and wait for a better one.',
      selection: 'Low ball: slice it back low. You can drive it with lots of lift, but the slice is the percentage play.',
    },
  },
  {
    id: 'def-backpedal',
    title: 'Backpedalling off a deep ball to the middle',
    category: 'defense',
    prompt: 'A deep, high ball lands near your baseline in the middle. You are moving backwards.',
    contact: { x: 0.6, y: -14.0 },
    wing: 'forehand',
    balance: 'backpedaling',
    incoming: { origin: { x: -1.0, y: 12.0 }, landingSpot: { x: 0.3, y: -11.2 }, shotType: 'topspin', paceKmh: 105, bounceHeight: 'high', timePressure: 'normal' },
    cards: { loop: 'go', block: 'risky', drive: 'risky', approach: 'avoid' },
    coach: {
      positioning: 'Deep heavy balls: start a step further back, on the bisector, so you move forward into contact rather than backwards.',
      placement: 'Off your back foot, go high through the middle, well past the service line. Do not try to change direction.',
      selection: 'Moving back, deep behind the baseline: loop it high and heavy to buy time to recover.',
    },
  },
  {
    id: 'def-flat-fh-run',
    title: 'Hard flat ball to your forehand corner',
    category: 'defense',
    prompt: 'They rip a flat backhand down the line to your forehand corner. You are on the run.',
    contact: { x: 5.0, y: -12.4 },
    wing: 'forehand',
    balance: 'stretched',
    incoming: { origin: { x: 2.7, y: 12.2 }, landingSpot: { x: 3.5, y: -10.4 }, shotType: 'flat', paceKmh: 125, bounceHeight: 'waist', timePressure: 'rushed' },
    cards: { block: 'go', slice: 'risky', loop: 'risky', drive: 'avoid' },
    coach: {
      positioning: 'Against a flat hitter, a deeper start on the bisector gives you the extra tenth of a second to reach the corner.',
      placement: 'On the run there is no great deep target: a shorter crosscourt angle that pulls them wide is best, through the middle, past the service line the safe fallback.',
      selection: 'Rushed and stretched: shorten up and block it deep. A big swing on the run is a coin flip.',
    },
  },

  // Neutral & attack
  {
    id: 'neu-cc-fh',
    title: 'Neutral crosscourt forehand rally',
    category: 'neutral',
    prompt: 'A steady crosscourt topspin forehand, waist high. You are set.',
    contact: { x: 3.3, y: -12.4 },
    wing: 'forehand',
    balance: 'balanced',
    incoming: { origin: { x: -2.6, y: 12.3 }, landingSpot: { x: 2.9, y: -10.6 }, shotType: 'topspin', paceKmh: 95, bounceHeight: 'waist', timePressure: 'plenty' },
    cards: { drive: 'go', loop: 'risky', slice: 'risky', approach: 'avoid' },
    coach: {
      positioning: 'In a crosscourt rally, recover to the bisector of their line and crosscourt replies: just off-centre toward the crosscourt side.',
      placement: 'Neutral ball: crosscourt and deep is the default. Bigger target, lower net, and you stay in position.',
      selection: 'Balanced and waist high: drive it. This is your rally ball.',
    },
  },
  {
    id: 'neu-cc-bh',
    title: 'Neutral crosscourt backhand rally',
    category: 'neutral',
    prompt: 'A crosscourt backhand rally ball, waist high, normal pace.',
    contact: { x: -3.3, y: -12.4 },
    wing: 'backhand',
    balance: 'balanced',
    incoming: { origin: { x: 2.6, y: 12.3 }, landingSpot: { x: -2.9, y: -10.6 }, shotType: 'topspin', paceKmh: 90, bounceHeight: 'waist', timePressure: 'normal' },
    cards: { drive: 'go', slice: 'risky', loop: 'risky', block: 'avoid' },
    coach: {
      positioning: 'Recover to the bisector of their two replies after every shot, not to the centre mark.',
      placement: 'Backhand to backhand: keep it crosscourt and deep until you get a short ball to attack.',
      selection: 'Balanced and waist high: drive it. Blocking a neutral ball gives them the initiative.',
    },
  },
  {
    id: 'att-short-fh',
    title: 'Short ball to your forehand',
    category: 'neutral',
    prompt: 'A short, sitting ball lands near the service line on your forehand side.',
    contact: { x: 2.0, y: -8.6 },
    wing: 'forehand',
    balance: 'stepping-in',
    incoming: { origin: { x: -1.5, y: 12.0 }, landingSpot: { x: 1.6, y: -7.4 }, shotType: 'topspin', paceKmh: 80, bounceHeight: 'waist', timePressure: 'plenty' },
    cards: { drive: 'go', approach: 'go', slice: 'risky', loop: 'avoid' },
    coach: {
      positioning: 'Hold the bisector at the baseline, ready to step in: short balls come from staying alert, not from standing inside the court.',
      placement: 'Inside the court, attack the open corner or their backhand and come forward. Their reply has less time to hurt you.',
      selection: 'Stepping in on a waist-high short ball: drive it or approach. Looping it gives back the advantage.',
    },
  },
  {
    id: 'att-short-slice',
    title: 'Short low slice: approach',
    category: 'neutral',
    prompt: 'A short, low slice lands inside the service line on your backhand side.',
    contact: { x: -1.9, y: -7.9 },
    wing: 'backhand',
    balance: 'stepping-in',
    incoming: { origin: { x: 1.8, y: 11.9 }, landingSpot: { x: -1.6, y: -6.9 }, shotType: 'slice', paceKmh: 70, bounceHeight: 'low', timePressure: 'normal' },
    cards: { approach: 'go', drive: 'risky', slice: 'risky', loop: 'avoid' },
    coach: {
      positioning: 'Against short slice, step in early. The ball stays low, so the earlier you reach it the higher you can meet it.',
      placement: 'Approach deep, ideally down the line, so you can close the net on the side the ball went.',
      selection: 'Low and short with your weight going forward: approach with a slice and follow it in.',
    },
  },
  {
    id: 'att-volley',
    title: 'At the net: covering the pass',
    category: 'neutral',
    volley: true,
    prompt: 'You are at the net. They hit a dipping topspin pass at your feet.',
    contact: { x: 1.6, y: -2.7 },
    wing: 'forehand',
    balance: 'stepping-in',
    incoming: { origin: { x: 2.9, y: 12.4 }, landingSpot: { x: 2.2, y: -5.0 }, shotType: 'topspin', paceKmh: 95, bounceHeight: 'low', timePressure: 'rushed' },
    cards: { block: 'go', slice: 'risky', drive: 'avoid', loop: 'avoid' },
    coach: {
      positioning: 'At the net, stand on the bisector of their line and crosscourt passes, about 2.5–3 m from the net.',
      placement: 'Low volley: play it deep and back down the line you approached. A low ball cannot be put away.',
      selection: 'A low ball at the net: short, firm block volley. No swing.',
    },
  },
  // Opponent off the baseline: deep, in no man's land, at the net
  {
    id: 'ret-serve-volley',
    title: 'Returning against serve-and-volley',
    category: 'returns',
    serveSide: 'deuce',
    prompt: 'They serve and charge the net. By the time you hit, they are arriving at the service line.',
    contact: { x: 2.9, y: -12.2 },
    wing: 'forehand',
    balance: 'balanced',
    oppAt: { x: 0.4, y: 6.6 },
    incoming: { origin: SRV_DEUCE, landingSpot: { x: 2.6, y: -5.3 }, shotType: '1st-serve', paceKmh: 150, bounceHeight: 'waist', timePressure: 'rushed' },
    cards: { block: 'go', drive: 'risky', loop: 'avoid', lob: 'avoid' },
    coach: {
      positioning: 'Against a serve-and-volleyer, still split the wide and T serves. A metre back is enough: their serve is a little slower so they can follow it in.',
      placement: 'Chip it low at their feet as they arrive. A ball they have to volley up from below the net cannot hurt you.',
      selection: 'Rushed, with them closing: a compact chip, dipping at their feet. A big swing or a lob gives them an easy first volley.',
    },
  },
  {
    id: 'neu-opp-deep',
    title: 'They are pinned deep behind the baseline',
    category: 'neutral',
    prompt: 'Your heavy crosscourt pushed them 3 m behind their baseline. Their slow reply lands short on your forehand.',
    contact: { x: 1.6, y: -9.6 },
    wing: 'forehand',
    balance: 'stepping-in',
    oppAt: { x: -1.6, y: 14.4 },
    incoming: { origin: { x: -2.8, y: 14.8 }, landingSpot: { x: 1.2, y: -8.4 }, shotType: 'topspin', paceKmh: 70, bounceHeight: 'waist', timePressure: 'plenty' },
    cards: { drive: 'go', loop: 'avoid', block: 'avoid', approach: 'go' },
    coach: {
      positioning: 'When they hit from far behind their baseline, the ball is slower and often lands short: hold a step inside your baseline, on the bisector.',
      placement: 'They are far back, so the short angles and the open court are wide open. Attack the space, not the player.',
      selection: 'They are pinned deep and the ball sits up: step in and attack or come to the net. A loop just lets them recover.',
    },
  },
  {
    id: 'neu-opp-nml',
    title: "They are stuck in no man's land",
    category: 'neutral',
    prompt: "Their approach floats; they stopped a metre behind the service line, in no man's land.",
    contact: { x: -2.4, y: -11.8 },
    wing: 'backhand',
    balance: 'balanced',
    oppAt: { x: 0.6, y: 8.2 },
    incoming: { origin: { x: 1.6, y: 9.4 }, landingSpot: { x: -2.0, y: -9.8 }, shotType: 'topspin', paceKmh: 85, bounceHeight: 'waist', timePressure: 'plenty' },
    cards: { drive: 'go', slice: 'risky', block: 'avoid', loop: 'risky' },
    coach: {
      positioning: 'They are hitting from inside the court, so their angles are sharper and you get less time: hold just behind the baseline on the bisector.',
      placement: 'Make them play from their feet: dip it low through the middle, or go past them deep into the corner.',
      selection: "Balanced, waist high, opponent in no man's land: drive it down at their feet so they have to volley up.",
    },
  },
  {
    id: 'def-opp-net-pass',
    title: 'Passing shot: they are at the net',
    category: 'defense',
    prompt: 'They approached and are now in the service box, close to the net. Their approach sits up on your forehand.',
    contact: { x: 3.2, y: -11.9 },
    wing: 'forehand',
    balance: 'balanced',
    oppAt: { x: 1.3, y: 3.4 },
    incoming: { origin: { x: 2.2, y: 7.6 }, landingSpot: { x: 2.7, y: -9.8 }, shotType: 'topspin', paceKmh: 90, bounceHeight: 'waist', timePressure: 'normal' },
    cards: { drive: 'go', slice: 'avoid', block: 'avoid', lob: 'risky' },
    coach: {
      positioning: 'As they hit an approach from mid-court, stay on the bisector of their line and crosscourt approaches, just behind the baseline: you need the time to pass.',
      placement: 'They are covering the line, so dip it crosscourt, low over the net and away from them. Anything near the middle or down their line is an easy volley.',
      selection: 'Balanced on a waist-high ball against a net player: pass, low and hard. Floating it in with a slice or block feeds the volley.',
    },
  },
  {
    id: 'def-opp-net-lob',
    title: 'Stretched wide, opponent tight to the net',
    category: 'defense',
    prompt: 'A sharp approach drags you wide on your backhand, and they have closed right in on the net.',
    contact: { x: -5.0, y: -12.6 },
    wing: 'backhand',
    balance: 'stretched',
    oppAt: { x: -0.4, y: 2.4 },
    incoming: { origin: { x: -1.4, y: 7.8 }, landingSpot: { x: -3.6, y: -10.2 }, shotType: 'topspin', paceKmh: 100, bounceHeight: 'waist', timePressure: 'rushed' },
    cards: { drive: 'avoid', slice: 'risky', block: 'avoid', lob: 'go' },
    coach: {
      positioning: 'When they approach from inside the court, cover both lines: the bisector sits nearer the middle than you think.',
      placement: 'They are tight to the net, so the deep court behind them is empty. Lift it deep down the line, over them and away from the side they are covering.',
      selection: 'Stretched and on the run against someone tight to the net: lob. A pass from here has to be perfect; the lob only has to be high.',
    },
  },
];

export const scenarioById = (id: string) => SCENARIOS.find((s) => s.id === id);

// ── Variations ────────────────────────────────────────────────────────────────
const jitter = (rand: () => number, amount: number) => (rand() * 2 - 1) * amount;
const round1 = (v: number) => Math.round(v * 10) / 10;

/** A random variation of a curated drill: positions and pace nudged, same answers. */
export function randomScenario(pool: DrillScenario[], rand: () => number = Math.random): DrillScenario {
  const base = pool[Math.floor(rand() * pool.length)] ?? SCENARIOS[0]!;
  const dx = jitter(rand, 0.45);
  const nudge = (p: Vec2, k = 1): Vec2 => ({ x: round1(p.x + dx * k), y: round1(p.y + jitter(rand, 0.3)) });
  const i = base.incoming;
  return {
    ...base,
    id: `${base.id}~${Math.floor(rand() * 1e6)}`,
    random: true,
    contact: nudge(base.contact),
    oppAt: base.oppAt && nudge(base.oppAt, -0.8),
    incoming: {
      ...i,
      // A server stands where they stand; rally hitters move around.
      origin: isServe(base) ? i.origin : nudge(i.origin, -0.8),
      landingSpot: nudge(i.landingSpot, 0.7),
      paceKmh: Math.round(i.paceKmh * (1 + jitter(rand, 0.07))),
    },
  };
}
