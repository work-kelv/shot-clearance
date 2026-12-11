/**
 * Live trainers: the three drills played inside a running rally. The engine plays everything except
 * the one decision being trained; these helpers turn the rally's current ball into the drill models'
 * inputs and turn your drill choice back into a shot the rally engine can play.
 */
import { COURT, type Vec2 } from '../courtGeometry';
import { HEATMAP_MODES, type CellResult, type HeatmapMode, type HeatmapResult } from '../heatmapCalculator';
import type { Grade } from '../rally/ballPath';
import { GRADING_LENS, yourOptions, type RallyState } from '../rally/rally';
import { autoShot, legalShots, type Footwork, type ShotTypeId } from '../shotModels';
import type { Balance, BounceHeight, DrillCategory, DrillGrade, DrillScenario, IncomingShotType, Intent, TimePressure } from './scenarios';
import { intentOdds, type IntentOdds } from './selection';

/** Rally footwork grades → drill grades (Great/Good = Go, OK = Risky, Poor = Avoid). */
export const gradeToDrill = (g: Grade): DrillGrade => (g === 'great' || g === 'good' ? 'go' : g === 'ok' ? 'risky' : 'avoid');

const BALANCE: Record<Footwork, Balance> = {
  set: 'balanced',
  'moving-forward': 'stepping-in',
  stretched: 'stretched',
  backpedaling: 'backpedaling',
  jammed: 'jammed',
};

/** The opponent's shot you are about to play. */
function lastOppShot(state: RallyState) {
  return [...state.shots].reverse().find((s) => s.by === 'opp' && !s.fault) ?? null;
}

/** Which tracker area this ball belongs to. */
export function liveCategory(state: RallyState): DrillCategory {
  const opp = lastOppShot(state);
  if (opp?.shot === 'serve') return 'returns';
  const b = state.ball;
  if (b && (b.footwork === 'stretched' || b.footwork === 'backpedaling' || b.footwork === 'jammed' || b.contact.y < -(COURT.halfLength + 1.4))) return 'defense';
  return 'neutral';
}

/** The current ball (phase 'decide') as a drill scenario, for the selection model. */
export function scenarioFromRally(state: RallyState): DrillScenario | null {
  const b = state.ball;
  const opp = lastOppShot(state);
  if (!b || !opp) return null;
  const serve = opp.shot === 'serve';
  const firstServeIn = serve && !state.shots.some((s) => s.by === 'opp' && s.fault);
  const spin = opp.path?.spin ?? 'topspin';
  const shotType: IncomingShotType = serve ? (firstServeIn ? '1st-serve' : '2nd-serve') : spin === 'backspin' ? 'slice' : spin === 'flat' ? 'flat' : 'topspin';
  const h = b.incoming.heightM;
  const bounceHeight: BounceHeight = h < 0.6 ? 'low' : h > 1.25 ? 'high' : 'waist';
  const pace = Math.round(b.incoming.speedKmh);
  const timePressure: TimePressure =
    b.footwork === 'jammed' ? 'jammed' : b.footwork === 'stretched' || pace >= 140 ? 'rushed' : pace < 85 && b.footwork === 'set' ? 'plenty' : 'normal';
  return {
    id: 'live',
    title: 'Live ball',
    category: liveCategory(state),
    prompt: '',
    contact: b.contact,
    wing: b.wing,
    balance: BALANCE[b.footwork],
    volley: b.volleying,
    serveSide: serve ? state.side : undefined,
    oppAt: state.opp,
    incoming: { origin: opp.from, landingSpot: opp.landing, shotType, paceKmh: pace, bounceHeight, timePressure },
    cards: liveCards(b.contact, b.volleying, state.opp),
    coach: { positioning: '', placement: '', selection: '' },
  };
}

/** Which intents make sense to offer for this ball (grades are filled in by `gradeLive`). */
function liveCards(contact: Vec2, volley: boolean, opp: Vec2): DrillScenario['cards'] {
  const cards: DrillScenario['cards'] = { drive: 'avoid', slice: 'avoid', block: 'avoid', loop: 'avoid' };
  if (!volley && contact.y > -(COURT.halfLength - 1.5)) cards.approach = 'avoid';
  if (!volley && (opp.y < 7.4 || contact.y < -(COURT.halfLength + 0.5))) cards.lob = 'avoid';
  return cards;
}

export interface LiveSelection {
  scenario: DrillScenario;
  odds: IntentOdds[];
  grades: Partial<Record<Intent, DrillGrade>>;
  best: Intent[];
}

/**
 * Grade every offered intent from the model's value (make − 0.55 × opponent attacks): the best and
 * anything within 0.04 of it are Go, within 0.14 Risky, the rest Avoid.
 */
export function gradeLive(s: DrillScenario, anchor: number): LiveSelection {
  const odds = intentOdds(s, anchor);
  const top = Math.max(...odds.map((o) => o.value));
  const grades: Partial<Record<Intent, DrillGrade>> = {};
  for (const o of odds) grades[o.intent] = o.value >= top - 0.04 ? 'go' : o.value >= top - 0.14 ? 'risky' : 'avoid';
  const scenario = { ...s, cards: grades };
  return { scenario, odds, grades, best: odds.filter((o) => grades[o.intent] === 'go').map((o) => o.intent) };
}

/** The stroke and target the engine plays for an intent. */
export function intentShot(state: RallyState, intent: Intent): { shot: ShotTypeId; cellId: string } {
  const b = state.ball!;
  const legal = legalShots(b.contact.y, b.wing, b.volleying);
  const natural = autoShot({ hitterY: b.contact.y, wing: b.wing, volleying: b.volleying, heightM: b.incoming.heightM, footwork: b.footwork });
  const drive: ShotTypeId = b.volleying ? 'volley' : b.wing === 'forehand' ? 'forehand' : 'backhand';
  const shot: ShotTypeId =
    intent === 'slice' && legal.includes('backhand-slice')
      ? 'backhand-slice'
      : intent === 'approach' && legal.includes('approach')
        ? 'approach'
        : intent === 'block'
          ? natural
          : legal.includes(drive)
            ? drive
            : natural;
  const map = (lens: HeatmapMode): HeatmapResult => {
    const opts = yourOptions(state, lens);
    return (opts.find((o) => o.shot === shot) ?? opts[0]!).heatmap;
  };
  const pick = (hm: HeatmapResult, keep: (c: CellResult) => boolean) => {
    const pool = hm.cells.filter(keep);
    return (pool.length ? pool : hm.cells).reduce((a, c) => (c.score > a.score ? c : a));
  };
  const deep = (c: CellResult) => c.cell.center.y > COURT.halfLength * 0.62;
  const middle = (c: CellResult) => Math.abs(c.cell.center.x) < 1.6;
  const cell =
    intent === 'drive' || intent === 'approach'
      ? map('aggressive').best
      : intent === 'loop' || intent === 'lob'
        ? pick(map('high-percentage'), deep)
        : intent === 'block'
          ? pick(map('high-percentage'), middle)
          : map('high-percentage').best;
  return { shot, cellId: cell.cell.id };
}

/** All three lens heatmaps for the stroke the engine would play (placement grading). */
export function lensMapsFor(state: RallyState, shot: ShotTypeId): Record<HeatmapMode, HeatmapResult> {
  const out = {} as Record<HeatmapMode, HeatmapResult>;
  for (const m of HEATMAP_MODES) {
    const opts = yourOptions(state, m.id);
    out[m.id] = (opts.find((o) => o.shot === shot) ?? opts[0]!).heatmap;
  }
  return out;
}

export { GRADING_LENS };
