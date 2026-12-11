/**
 * Pattern drills: players train sequences, not single shots. A pattern says which spot fits each of
 * your shots given where you hit from (tactical position) and what you did on the shot before; the
 * live rally grades every shot against it and the point as a whole.
 */
import type { Vec2 } from '../courtGeometry';
import { positionAt, spotFor, type SpotId, type TacticalPosition } from './tactics';
import type { Zone } from './zones';

export type PatternId = 'cross-then-line' | 'deep-then-corner' | 'corner-to-corner';

export interface PatternShot {
  /** Your contact point (your half, y < 0). */
  from: Vec2;
  zone: Zone;
}

export interface PatternCheck {
  ok: boolean;
  /** What the pattern wanted on this shot, e.g. "crosscourt (4)". */
  wanted: string;
}

export interface PatternSpec {
  id: PatternId;
  label: string;
  /** One line for the coach card. */
  blurb: string;
  /** What to play next from this position (before you hit). */
  next: (from: Vec2, prev: PatternShot | null) => string;
  check: (shot: PatternShot, prev: PatternShot | null) => PatternCheck;
}

const BACK: TacticalPosition[] = ['maneuver', 'neutral', 'deep'];
const isBack = (from: Vec2) => BACK.includes(positionAt(from).id);
/** Spot 1·2 (the Target grid's T) counts as either 1 or 2. */
const hasSpot = (zone: Zone, from: Vec2, spots: SpotId[]) => {
  const s = spotFor(zone, from);
  return !!s && (spots.includes(s) || (s === '1·2' && (spots.includes('1') || spots.includes('2'))));
};
/** A side lane (corner or angle), not the middle. */
const side = (z: Zone) => (Math.abs(z.center.x) > 1 ? Math.sign(z.center.x) : 0);

export const PATTERNS: Record<PatternId, PatternSpec> = {
  'cross-then-line': {
    id: 'cross-then-line',
    label: 'Crosscourt, then down the line',
    blurb: 'Rally crosscourt (4) from the back; when you get a short ball and move in, change direction down the line (6) or angle it (5).',
    next: (from) => (isBack(from) ? 'From the back: crosscourt deep (4).' : "You're in: down the line (6) or the angle (5)."),
    check: (s) =>
      isBack(s.from) ? { ok: hasSpot(s.zone, s.from, ['4']), wanted: 'crosscourt deep (4)' } : { ok: hasSpot(s.zone, s.from, ['6', '5']), wanted: 'down the line (6) or the angle (5)' },
  },
  'deep-then-corner': {
    id: 'deep-then-corner',
    label: 'Neutralise deep, attack the corner',
    blurb: 'From deep or neutral, go deep through the middle (3 or 2) to take away their angles; from inside the baseline, attack a corner (4, 6) or the angle (5).',
    next: (from) => {
      const p = positionAt(from).id;
      return p === 'deep' || p === 'neutral' ? 'Neutralise: deep middle (3) or deep T (2).' : 'Attack: a corner (4 or 6) or the angle (5).';
    },
    check: (s) => {
      const p = positionAt(s.from).id;
      return p === 'deep' || p === 'neutral'
        ? { ok: hasSpot(s.zone, s.from, ['3', '2']), wanted: 'deep middle (3) or deep T (2)' }
        : { ok: hasSpot(s.zone, s.from, ['4', '6', '5']), wanted: 'a corner (4 / 6) or the angle (5)' };
    },
  },
  'corner-to-corner': {
    id: 'corner-to-corner',
    label: 'Corner to corner',
    blurb: 'Make them run: every shot goes to a side lane, the opposite side from your last one.',
    next: (_from, prev) => (prev && side(prev.zone) ? `Switch: the ${side(prev.zone) > 0 ? 'left' : 'right'} side this time.` : 'Start with either corner or angle.'),
    check: (s, prev) => {
      const now = side(s.zone);
      const before = prev ? side(prev.zone) : 0;
      if (!before) return { ok: now !== 0, wanted: 'a side lane (corner or angle)' };
      return { ok: now === -before, wanted: `the ${before > 0 ? 'left' : 'right'} side` };
    },
  },
};

export const PATTERN_ORDER: PatternId[] = ['cross-then-line', 'deep-then-corner', 'corner-to-corner'];
export const isPattern = (v: unknown): v is PatternId => typeof v === 'string' && v in PATTERNS;

/** Share of shots that followed the pattern (null before any). */
export const patternScore = (checks: PatternCheck[]) => (checks.length ? checks.filter((c) => c.ok).length / checks.length : null);
