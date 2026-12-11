/**
 * The tactical language layered on the Target grid: numbered target spots (where the ball goes TO)
 * and tactical positions (where you hit it FROM), after the 7 Shot Tennis framework, combined with
 * our own zones. The spots are a vocabulary and a playbook, not a grade: the engine's zone ratings
 * still decide what was best on a given ball.
 *
 * Spots on the far half (hitter frame, y = distance past the net):
 *   7       drop / touch zone, short in the middle
 *   5       the angle, wide at the service line
 *   1       short T: middle, just inside the service line
 *   2       deep T: middle, just beyond the service line
 *   (1·2    a zone covering both, on the Target grid)
 *   3       deep middle
 *   4 / 6   deep corner: 4 crosscourt, 6 down the line (the direction decides the number)
 */
import { COURT, type Vec2 } from '../courtGeometry';
import type { Zone } from './zones';

export type SpotId = '1' | '2' | '1·2' | '3' | '4' | '6' | '5' | '7';

export interface SpotSpec {
  id: SpotId;
  name: string;
  where: string;
  why: string;
}

export const SPOTS: SpotSpec[] = [
  { id: '1', name: 'Short T', where: 'Middle, just inside the service line', why: 'Low into the middle: the chip approach and the ball at their feet, with no angle back.' },
  { id: '2', name: 'Deep T', where: 'Middle, just beyond the service line', why: 'Through the middle with margin: takes the angles away and sets up the approach.' },
  { id: '3', name: 'Deep middle', where: 'Middle, near the baseline', why: 'The safe reset: biggest margin, no angle back to you.' },
  { id: '4', name: 'Deep crosscourt', where: 'Deep corner, crosscourt', why: 'The rally ball: longest court, over the low middle of the net.' },
  { id: '6', name: 'Down the line', where: 'Deep corner, down the line', why: 'The change of direction and the approach: shorter court, higher net, so take it on a good ball.' },
  { id: '5', name: 'The angle', where: 'Wide, at the service line', why: 'Pulls them off the court and opens the space for the next ball.' },
  { id: '7', name: 'Touch', where: 'Short middle, just over the net', why: 'The drop shot and drop volley, when they are deep or slow forward.' },
];
export const spotSpec = (id: SpotId) => SPOTS.find((s) => s.id === id)!;

export type TacticalPosition = 'conclude' | 'attack' | 'maneuver' | 'neutral' | 'deep';

export interface PositionSpec {
  id: TacticalPosition;
  label: string;
  /** Distance from the net where this position starts and ends (metres). */
  from: number;
  to: number;
  goal: string;
  /** Spots to look for, in order. */
  spots: SpotId[];
  plan: string;
}

const B = COURT.halfLength;

/** Ordered net to back. Neutral is the baseline ±1 m; Attack straddles the service line. */
export const POSITIONS: PositionSpec[] = [
  {
    id: 'conclude',
    label: 'Conclude',
    from: 0,
    to: 4.6,
    goal: 'Finish the point',
    spots: ['5', '7', '1'],
    plan: 'Finish into the open court: the angle (5), the touch (7), or low at their feet through the middle (1).',
  },
  {
    id: 'attack',
    label: 'Attack',
    from: 4.6,
    to: 7.8,
    goal: 'Take time away and come in',
    spots: ['6', '2', '1'],
    plan: 'Take it early: drive down the line (6) and follow it in, or through the middle (2, or low to 1) to take the angles away.',
  },
  {
    id: 'maneuver',
    label: 'Maneuver',
    from: 7.8,
    to: B - 1,
    goal: 'Move them and create the short ball',
    spots: ['4', '5', '6'],
    plan: 'Move them: deep crosscourt (4), the angle (5) or down the line (6) to open the court.',
  },
  {
    id: 'neutral',
    label: 'Neutral',
    from: B - 1,
    to: B + 1,
    goal: 'Rally with margin',
    spots: ['4', '3'],
    plan: 'Rally deep crosscourt (4), or deep middle (3) to reset. Change down the line (6) only off a comfortable ball.',
  },
  {
    id: 'deep',
    label: 'Deep',
    from: B + 1,
    to: B + 6,
    goal: 'Defend and buy time',
    spots: ['3', '4'],
    plan: 'Defend: high and deep through the middle (3) or crosscourt (4). No down the line or angles from here.',
  },
];
export const positionSpec = (id: TacticalPosition) => POSITIONS.find((p) => p.id === id)!;

/** The tactical position of a contact point on either half (by distance from the net). */
export function positionAt(contact: Vec2): PositionSpec {
  const d = Math.abs(contact.y);
  return POSITIONS.find((p) => d < p.to) ?? POSITIONS[POSITIONS.length - 1]!;
}

/**
 * The spot a zone stands for when hit from `from` (hitter frame, far half y > 0, same x axis). Deep
 * corners are 4 crosscourt and 6 down the line; from the middle lane (within 1.37 m of the centre line) a corner counts as 4.
 */
export function spotFor(zone: Zone, from?: Vec2): SpotId | null {
  if (!zone.spot) return null;
  if (zone.spot !== '4·6') return zone.spot as SpotId;
  if (!from || Math.abs(from.x) < COURT.halfSinglesWidth / 3) return '4';
  return Math.sign(from.x) === Math.sign(zone.center.x) ? '6' : '4';
}

/** "spot 6 · down the line" for a zone hit from a contact point, or '' when the zone has no spot. */
export function spotTag(zone: Zone, from?: Vec2): string {
  const s = spotFor(zone, from);
  if (!s) return '';
  return s === '4' ? 'spot 4 · crosscourt' : s === '6' ? 'spot 6 · down the line' : `spot ${s}`;
}

/** How a chosen zone sits against the playbook for a position. */
export function playbookNote(zone: Zone | null, from: Vec2): { position: PositionSpec; spot: SpotId | null; onPlan: boolean; text: string } {
  const position = positionAt(from);
  const spot = zone ? spotFor(zone, from) : null;
  // A zone covering both 1 and 2 matches either.
  const onPlan = !!spot && (position.spots.includes(spot) || (spot === '1·2' && (position.spots.includes('1') || position.spots.includes('2'))));
  const list = position.spots.join(', ');
  const text = onPlan
    ? `From ${position.label}, ${spot} is on the playbook (${list}).`
    : `From ${position.label}, the playbook looks for ${list}${spot ? `; you went ${spot}` : ''}.`;
  return { position, spot, onPlan, text };
}
