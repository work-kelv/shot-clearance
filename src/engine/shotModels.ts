/**
 * Shot-type models, tuned for a club / intermediate player rather than tour precision.
 * Every number here is a plain, inspectable assumption the heatmap calculator consumes.
 *
 * The forehand and topspin backhand depend on the player's profile (grip / backhand style);
 * the slice, approach and volley are grip-independent (all continental-ish).
 */
import type { Vec2 } from './courtGeometry';
import { clamp } from './mathUtils';

export type ShotTypeId = 'forehand' | 'backhand' | 'backhand-slice' | 'approach' | 'volley';
export type SpinKind = 'topspin' | 'backspin' | 'flat';
export type Wing = 'forehand' | 'backhand';

// ── Player profiles ───────────────────────────────────────────────────────────
export type Handedness = 'right' | 'left';
export type ForehandGrip = 'continental' | 'eastern' | 'semi-western' | 'western';
export type BackhandStyle = 'two-handed' | 'one-handed';

export interface PlayerProfile {
  hand: Handedness;
  forehandGrip: ForehandGrip;
  backhand: BackhandStyle;
}

export const DEFAULT_PROFILE: PlayerProfile = { hand: 'right', forehandGrip: 'semi-western', backhand: 'two-handed' };

export const GRIP_ORDER: ForehandGrip[] = ['continental', 'eastern', 'semi-western', 'western'];
export const GRIP_LABEL: Record<ForehandGrip, string> = {
  continental: 'Continental',
  eastern: 'Eastern',
  'semi-western': 'Semi-Western',
  western: 'Western',
};
export const GRIP_SHORT: Record<ForehandGrip, string> = {
  continental: 'Cont.',
  eastern: 'Eastern',
  'semi-western': 'Semi-W',
  western: 'Western',
};
export const BACKHAND_LABEL: Record<BackhandStyle, string> = {
  'two-handed': 'Two-handed',
  'one-handed': 'One-handed',
};

/** "right-handed, semi-western forehand, two-handed backhand" */
export function describeProfile(p: PlayerProfile): string {
  return `${p.hand}-handed, ${GRIP_LABEL[p.forehandGrip].toLowerCase()} forehand, ${BACKHAND_LABEL[p.backhand].toLowerCase()} backhand`;
}

/**
 * Sign of the world x-direction of a player's forehand side.
 * Near-half players face +y (their right is +x); far-half players face −y (their right is −x).
 */
export function forehandSideSign(profile: PlayerProfile, farSide: boolean): 1 | -1 {
  const right = profile.hand === 'right' ? 1 : -1;
  return (farSide ? -right : right) as 1 | -1;
}

// ── Shot model ────────────────────────────────────────────────────────────────
export interface ShotModel {
  id: ShotTypeId;
  label: string;
  shortLabel: string;
  spin: SpinKind;
  description: string;
  /** Which wing the stroke is played on (null = either / not modelled, e.g. approach, volley). */
  wing: Wing | null;
  /** Comfortable cruising pace off the racquet (km/h). */
  nominalSpeedKmh: number;
  /** Slowest pace still hit with intent – used when the target forces the ball to dip. */
  minSpeedKmh: number;
  /** Magnus multiplier on gravity: topspin pulls the ball down (>1), slice floats it (<1). */
  gravityFactor: number;
  /** Typical contact height above the court (m). */
  contactHeightM: number;
  /** Net clearance the stroke is normally played with for control (m). */
  minNetClearanceM: number;
  /** 1-σ horizontal aiming error (degrees). */
  lateralErrorDeg: number;
  /** 1-σ height error as the ball passes the net (m, at a 12 m net distance). */
  verticalErrorM: number;
  /** 1-σ landing depth error (m, at a 20 m shot). */
  depthErrorM: number;
  /** Extra lateral error per 20° change of direction (0 = redirects effortlessly). */
  redirectSensitivity: number;
  /** 0–1 how heavy/penetrating the ball is (drives forced errors and pressure). */
  penetration: number;
  /** Typical post-bounce travel before an opponent can play it (m). */
  postBounceTravelM: number;
  /** Fraction of horizontal speed kept after the bounce. */
  postBounceSpeedFactor: number;
  /** 0–1 feel for decelerated, sharply dipping balls (short angles, drops). */
  touchSkill: number;
  /** Hitter y-range (m, negative = near half) where this stroke is natural. */
  idealHitterY: [number, number];
  /** Where the hitter should recover after this stroke (y). */
  recoveryY: number;
}

type StrokeTuning = Omit<ShotModel, 'id' | 'shortLabel' | 'wing' | 'idealHitterY' | 'recoveryY'>;

const BASELINE: Pick<ShotModel, 'idealHitterY' | 'recoveryY'> = { idealHitterY: [-14, -9], recoveryY: -12.3 };

export const FOREHAND_BY_GRIP: Record<ForehandGrip, StrokeTuning> = {
  continental: {
    label: 'Continental Forehand (Flat)',
    spin: 'flat',
    description: 'Flat, low-contact forehand. Penetrates and stays low, but little spin means a thin net margin and poor control on high balls.',
    nominalSpeedKmh: 96,
    minSpeedKmh: 55,
    gravityFactor: 1.08,
    contactHeightM: 0.85,
    minNetClearanceM: 0.24,
    lateralErrorDeg: 2.3,
    verticalErrorM: 0.33,
    depthErrorM: 1.85,
    redirectSensitivity: 0.45,
    penetration: 0.74,
    postBounceTravelM: 2.4,
    postBounceSpeedFactor: 0.68,
    touchSkill: 0.85,
  },
  eastern: {
    label: 'Eastern Forehand (Drive)',
    spin: 'topspin',
    description: 'Flatter drive with moderate topspin. Most pace through the court; a lower, more penetrating ball with less net margin than semi-western.',
    nominalSpeedKmh: 106,
    minSpeedKmh: 58,
    gravityFactor: 1.32,
    contactHeightM: 0.95,
    minNetClearanceM: 0.32,
    lateralErrorDeg: 2.0,
    verticalErrorM: 0.3,
    depthErrorM: 1.65,
    redirectSensitivity: 0.45,
    penetration: 0.84,
    postBounceTravelM: 2.6,
    postBounceSpeedFactor: 0.65,
    touchSkill: 0.8,
  },
  'semi-western': {
    label: 'Semi-Western Forehand (Topspin)',
    spin: 'topspin',
    description: 'Heavy, dipping rally ball. Topspin lets it clear the net high and still land in.',
    nominalSpeedKmh: 100,
    minSpeedKmh: 58,
    gravityFactor: 1.6,
    contactHeightM: 1.0,
    minNetClearanceM: 0.4,
    lateralErrorDeg: 2.0,
    verticalErrorM: 0.3,
    depthErrorM: 1.5,
    redirectSensitivity: 0.5,
    penetration: 0.78,
    postBounceTravelM: 2.6,
    postBounceSpeedFactor: 0.62,
    touchSkill: 0.8,
  },
  western: {
    label: 'Western Forehand (Heavy Topspin)',
    spin: 'topspin',
    description: 'Maximum topspin: big net margin, sharp dip for short angles and a high kick — but less pace and harder to redirect.',
    nominalSpeedKmh: 96,
    minSpeedKmh: 60,
    gravityFactor: 1.9,
    contactHeightM: 1.1,
    minNetClearanceM: 0.5,
    lateralErrorDeg: 2.1,
    verticalErrorM: 0.3,
    depthErrorM: 1.35,
    redirectSensitivity: 0.58,
    penetration: 0.72,
    postBounceTravelM: 3.0,
    postBounceSpeedFactor: 0.6,
    touchSkill: 0.78,
  },
};

export const BACKHAND_BY_STYLE: Record<BackhandStyle, StrokeTuning> = {
  'two-handed': {
    label: 'Two-Handed Backhand (Topspin)',
    spin: 'topspin',
    description: 'Compact and stable on pace; redirects well, slightly less spin and reach than the forehand.',
    nominalSpeedKmh: 92,
    minSpeedKmh: 56,
    gravityFactor: 1.4,
    contactHeightM: 0.95,
    minNetClearanceM: 0.38,
    lateralErrorDeg: 1.9,
    verticalErrorM: 0.28,
    depthErrorM: 1.45,
    redirectSensitivity: 0.38,
    penetration: 0.68,
    postBounceTravelM: 2.4,
    postBounceSpeedFactor: 0.6,
    touchSkill: 0.65,
  },
  'one-handed': {
    label: 'One-Handed Backhand (Topspin)',
    spin: 'topspin',
    description: 'Long, whippy swing: good angles and feel, but needs more set-up time and is harder to redirect on pace.',
    nominalSpeedKmh: 90,
    minSpeedKmh: 55,
    gravityFactor: 1.35,
    contactHeightM: 0.95,
    minNetClearanceM: 0.38,
    lateralErrorDeg: 2.05,
    verticalErrorM: 0.29,
    depthErrorM: 1.5,
    redirectSensitivity: 0.5,
    penetration: 0.66,
    postBounceTravelM: 2.5,
    postBounceSpeedFactor: 0.6,
    touchSkill: 0.74,
  },
};

const SLICE: ShotModel = {
  id: 'backhand-slice',
  label: 'Backhand Slice',
  shortLabel: 'slice',
  spin: 'backspin',
  wing: 'backhand',
  description: 'Low, skidding, floaty trajectory. Skims the net, stays low, buys time; little winner pace.',
  nominalSpeedKmh: 78,
  minSpeedKmh: 48,
  gravityFactor: 0.72,
  contactHeightM: 0.85,
  minNetClearanceM: 0.18,
  lateralErrorDeg: 2.2,
  verticalErrorM: 0.24,
  depthErrorM: 1.8,
  redirectSensitivity: 0.42,
  penetration: 0.42,
  postBounceTravelM: 1.8,
  postBounceSpeedFactor: 0.55,
  touchSkill: 0.6,
  idealHitterY: [-15, -3],
  recoveryY: -12.3,
};

const APPROACH: ShotModel = {
  id: 'approach',
  label: 'Approach Shot',
  shortLabel: 'approach',
  spin: 'topspin',
  wing: null,
  description: 'Hit moving forward off a short ball, then close the net. Depth and direction beat raw pace.',
  nominalSpeedKmh: 88,
  minSpeedKmh: 52,
  gravityFactor: 1.2,
  contactHeightM: 0.85,
  minNetClearanceM: 0.3,
  lateralErrorDeg: 2.3,
  verticalErrorM: 0.28,
  depthErrorM: 1.6,
  redirectSensitivity: 0.55,
  penetration: 0.62,
  postBounceTravelM: 2.2,
  postBounceSpeedFactor: 0.6,
  touchSkill: 0.5,
  idealHitterY: [-8.5, -3.5],
  recoveryY: -3.4,
};

const VOLLEY: ShotModel = {
  id: 'volley',
  label: 'Volley',
  shortLabel: 'volley',
  spin: 'flat',
  wing: null,
  description: 'Short punch at the net. High contact makes angles available; depth or angle, never floaty middle.',
  nominalSpeedKmh: 68,
  minSpeedKmh: 32,
  gravityFactor: 1.0,
  contactHeightM: 1.15,
  minNetClearanceM: 0.12,
  lateralErrorDeg: 2.4,
  verticalErrorM: 0.2,
  depthErrorM: 1.3,
  redirectSensitivity: 0.2,
  penetration: 0.55,
  postBounceTravelM: 1.6,
  postBounceSpeedFactor: 0.55,
  touchSkill: 0.85,
  idealHitterY: [-4.5, -0.8],
  recoveryY: -3.2,
};

export const SHOT_ORDER: ShotTypeId[] = ['forehand', 'backhand', 'backhand-slice', 'approach', 'volley'];

/** The stroke model for a shot type as played by this player. */
export function resolveShotModel(id: ShotTypeId, profile: PlayerProfile): ShotModel {
  switch (id) {
    case 'forehand':
      return { ...FOREHAND_BY_GRIP[profile.forehandGrip], ...BASELINE, id, shortLabel: 'forehand', wing: 'forehand' };
    case 'backhand':
      return { ...BACKHAND_BY_STYLE[profile.backhand], ...BASELINE, id, shortLabel: 'backhand', wing: 'backhand' };
    case 'backhand-slice':
      // One-handers slice off the same grip and swing shape: a little more control and feel.
      return profile.backhand === 'one-handed'
        ? { ...SLICE, lateralErrorDeg: 2.05, touchSkill: 0.7, description: `${SLICE.description} A natural shot for a one-hander.` }
        : SLICE;
    case 'approach':
      return APPROACH;
    case 'volley':
      return VOLLEY;
  }
}

/**
 * Swing-path effect on aim for a forehand/backhand: "pulling" the ball across your body is the natural
 * direction, "pushing" it the other way (e.g. an inside-out forehand) is a little less accurate.
 * `shotAngleDeg` is + toward world +x. Returns a lateral-error multiplier and the pull amount (−1…1).
 */
export function swingPathEffect(model: ShotModel, profile: PlayerProfile, shotAngleDeg: number): { mult: number; pull: number } {
  if (!model.wing) return { mult: 1, pull: 0 };
  // Near-half hitter: forehand side = +x for a right-hander. The forehand pulls toward the backhand side and vice versa.
  const fhSide = forehandSideSign(profile, false);
  const pullDir = model.wing === 'forehand' ? -fhSide : fhSide;
  const pull = clamp((shotAngleDeg * pullDir) / 25, -1, 1);
  return { mult: 1 - 0.05 * Math.max(0, pull) + 0.14 * Math.max(0, -pull), pull };
}

// ── Receiving side: how comfortable is each wing at a given contact height? ──
interface StrikeZone {
  base: number;
  /** Comfortable contact-height band (m). */
  low: number;
  high: number;
  /** Strength lost per 0.4 m below `low` / per 0.5 m above `high`. */
  lowPenalty: number;
  highPenalty: number;
}

export const FOREHAND_ZONE: Record<ForehandGrip, StrikeZone> = {
  continental: { base: 1, low: 0.55, high: 1.1, lowPenalty: 0.08, highPenalty: 0.34 },
  eastern: { base: 1, low: 0.62, high: 1.25, lowPenalty: 0.13, highPenalty: 0.26 },
  'semi-western': { base: 1, low: 0.72, high: 1.45, lowPenalty: 0.2, highPenalty: 0.18 },
  western: { base: 1, low: 0.9, high: 1.6, lowPenalty: 0.32, highPenalty: 0.12 },
};

export const BACKHAND_ZONE: Record<BackhandStyle, StrikeZone> = {
  'two-handed': { base: 0.9, low: 0.65, high: 1.3, lowPenalty: 0.18, highPenalty: 0.24 },
  'one-handed': { base: 0.86, low: 0.55, high: 1.1, lowPenalty: 0.1, highPenalty: 0.42 },
};

/**
 * 0.45–1: how well a player handles a ball on this wing at this contact height
 * (1 = a comfortable forehand in the strike zone). Volleys ignore height and grip.
 */
export function wingStrength(profile: PlayerProfile, wing: Wing, contactHeightM: number, kind: 'bounce' | 'volley'): number {
  if (kind === 'volley') return wing === 'forehand' ? 1 : 0.92;
  const z = wing === 'forehand' ? FOREHAND_ZONE[profile.forehandGrip] : BACKHAND_ZONE[profile.backhand];
  const h = contactHeightM;
  const s = z.base - z.lowPenalty * Math.max(0, (z.low - h) / 0.4) - z.highPenalty * Math.max(0, (h - z.high) / 0.5);
  return clamp(s, 0.45, 1);
}

/**
 * A receiver's habits beyond grip: how fast they move and which balls they dislike.
 * Penalties are subtracted from wing strength (0–1) when the ball they meet matches.
 */
export interface ReceiverTraits {
  speedFactor: number;
  lowPenalty: number;
  highPenalty: number;
  backhandPenalty: number;
  /** Balls that drag them forward inside the baseline. */
  shortPenalty: number;
  /** Plain description, e.g. "struggles with low, skidding balls". */
  note: string;
}

export const NO_TRAITS: ReceiverTraits = { speedFactor: 1, lowPenalty: 0, highPenalty: 0, backhandPenalty: 0, shortPenalty: 0, note: '' };

/** How much a receiver's habits lower their wing strength for this ball (0 = no effect). `depthY`: metres from the net where they meet it. */
export function traitPenalty(t: ReceiverTraits, wing: Wing, contactHeightM: number, depthY: number): number {
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  return (
    (wing === 'backhand' ? t.backhandPenalty : 0) +
    t.lowPenalty * clamp01((0.65 - contactHeightM) / 0.3) +
    t.highPenalty * clamp01((contactHeightM - 1.15) / 0.4) +
    t.shortPenalty * clamp01((9.5 - depthY) / 3)
  );
}

/** Which wing a far-half player uses for a ball met at `contact` while standing at `at`. */
export function receivingWing(profile: PlayerProfile, at: Vec2, contact: Vec2): Wing {
  const lateral = (contact.x - at.x) * forehandSideSign(profile, true);
  // Balls almost straight at the body: most players run round to the forehand.
  return lateral > -0.25 ? 'forehand' : 'backhand';
}

// ── Position / touch error ────────────────────────────────────────────────────
/** Metres the hitter stands outside the stroke's natural court position. */
export function metresOutOfPosition(model: ShotModel, hitter: Vec2): number {
  const [minY, maxY] = model.idealHitterY;
  if (hitter.y < minY) return minY - hitter.y;
  if (hitter.y > maxY) return hitter.y - maxY;
  return 0;
}

/** Error multiplier for hitting this stroke from an unnatural court position (capped at 2.2×). */
export function positionErrorMultiplier(model: ShotModel, hitter: Vec2): number {
  return clamp(1 + 0.12 * metresOutOfPosition(model, hitter), 1, 2.2);
}

/**
 * Extra error when the target forces a decelerated, sharply dipping ball.
 * `paceFraction` = played pace / nominal pace.
 */
export function touchErrorMultiplier(model: ShotModel, paceFraction: number): number {
  return 1 + (1 - model.touchSkill) * clamp(1 - paceFraction) * 1.6;
}

// ── Incoming ball & footwork (what you are hitting, and how you got there) ───
export type Footwork = 'set' | 'moving-forward' | 'stretched' | 'backpedaling' | 'jammed';

export const FOOTWORK_LABEL: Record<Footwork, string> = {
  set: 'Balanced / set',
  'moving-forward': 'Moving forward',
  stretched: 'Stretched wide',
  backpedaling: 'Backpedalling',
  jammed: 'Jammed (too close)',
};

/** Error multiplier, extra change-of-direction sensitivity and pace kept, per footwork state. */
export const FOOTWORK_EFFECT: Record<Footwork, { error: number; redirect: number; depth: number; pace: number }> = {
  set: { error: 1, redirect: 1, depth: 1, pace: 1 },
  'moving-forward': { error: 1.06, redirect: 1.05, depth: 1.15, pace: 1 },
  stretched: { error: 1.3, redirect: 1.6, depth: 1.1, pace: 0.88 },
  backpedaling: { error: 1.22, redirect: 1.2, depth: 1.2, pace: 0.9 },
  jammed: { error: 1.18, redirect: 1.3, depth: 1.05, pace: 0.88 },
};

export interface IncomingBall {
  /** Pace of the incoming shot off the opponent's racquet (km/h). */
  speedKmh: number;
  spin: SpinKind;
  /** Height you meet it at (m). */
  heightM: number;
}

export type IncomingPresetId = 'neutral' | 'heavy-high' | 'low-slice' | 'hard-flat' | 'short-weak';

export const INCOMING_PRESETS: Record<IncomingPresetId, { label: string; ball: IncomingBall; footwork: Footwork }> = {
  neutral: { label: 'Neutral rally ball', ball: { speedKmh: 90, spin: 'topspin', heightM: 1.0 }, footwork: 'set' },
  'heavy-high': { label: 'Heavy high topspin', ball: { speedKmh: 95, spin: 'topspin', heightM: 1.6 }, footwork: 'backpedaling' },
  'low-slice': { label: 'Low skidding slice', ball: { speedKmh: 75, spin: 'backspin', heightM: 0.5 }, footwork: 'set' },
  'hard-flat': { label: 'Hard flat pace', ball: { speedKmh: 120, spin: 'flat', heightM: 0.95 }, footwork: 'stretched' },
  'short-weak': { label: 'Short weak ball', ball: { speedKmh: 65, spin: 'topspin', heightM: 1.0 }, footwork: 'moving-forward' },
};

export const INCOMING_ORDER: IncomingPresetId[] = ['neutral', 'heavy-high', 'low-slice', 'hard-flat', 'short-weak'];

/**
 * 0.45–1: how comfortable YOU are hitting this stroke at this contact height.
 * The slice is played from a high-to-low swing, so low balls suit it and only very high ones hurt.
 */
export function contactComfort(model: ShotModel, profile: PlayerProfile, contactHeightM: number): number {
  if (model.id === 'backhand-slice') return clamp(1 - 0.22 * Math.max(0, (contactHeightM - 1.25) / 0.5), 0.45, 1);
  if (!model.wing) return 1;
  return wingStrength(profile, model.wing, contactHeightM, 'bounce');
}

// ── Which shots are on? ───────────────────────────────────────────────────────
/** Court zone from the hitter's distance to the net (near-half y, negative). */
export function courtZone(hitterY: number): 'net' | 'mid' | 'baseline' {
  if (hitterY > -4.5) return 'net';
  if (hitterY > -8.5) return 'mid';
  return 'baseline';
}

/** Shots that make sense for this ball: by court zone and the side the ball is on. */
export function legalShots(hitterY: number, wing: Wing, volleying = courtZone(hitterY) === 'net'): ShotTypeId[] {
  if (volleying) return ['volley'];
  const zone = courtZone(hitterY);
  const groundstrokes: ShotTypeId[] = wing === 'forehand' ? ['forehand'] : ['backhand', 'backhand-slice'];
  return zone === 'baseline' ? groundstrokes : ['approach', ...groundstrokes];
}

/**
 * The shot a player would naturally play: volley in the air, approach off a ball at a decent height
 * inside the baseline, a slice for a low or stretched backhand, otherwise the wing's drive.
 */
export function autoShot(o: { hitterY: number; wing: Wing; volleying: boolean; heightM: number; footwork: Footwork }): ShotTypeId {
  const legal = legalShots(o.hitterY, o.wing, o.volleying);
  if (o.volleying) return 'volley';
  if (legal.includes('approach') && o.heightM >= 0.6 && o.footwork !== 'stretched' && o.footwork !== 'backpedaling') return 'approach';
  if (o.wing === 'backhand') return o.heightM < 0.45 || o.footwork === 'stretched' ? 'backhand-slice' : 'backhand';
  return 'forehand';
}

/** Which wing a near-half player meets the ball on, given where they started and where they make contact. */
export function nearWing(profile: PlayerProfile, from: Vec2, contact: Vec2): Wing {
  const lateral = (contact.x - from.x) * forehandSideSign(profile, false);
  return lateral > -0.25 ? 'forehand' : 'backhand';
}
