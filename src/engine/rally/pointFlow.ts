/**
 * The point-by-point flow around the rally engine: auto-played steps, footwork grades, the score,
 * and what to record when a point ends. Pure: `advance` returns the next session and a list of
 * effects (log writes) for the caller to run, so the UI never reads score state from a stale render.
 */
import { gradeToDrill } from '../drills/live';
import type { DrillCategory, DrillGrade } from '../drills/scenarios';
import { autoShot } from '../shotModels';
import { bestOption } from '../recommend';
import { ARCHETYPES } from './archetypes';
import { hintPosition } from './ballPath';
import { GRADING_LENS, confirmPosition, playYourShot, yourOptions, type Grade, type RallyState } from './rally';
import { awardPoint, newMatch, pointLabel, type MatchScore, type Who } from './scoring';
import { pointLog, type PointLog } from './sessionLog';

export interface PointSession {
  rally: RallyState;
  /** The point as it started (seed and setup), for replays. */
  pointStart: RallyState;
  /** A replay of `pointStart`: nothing is scored or logged. */
  replaying: boolean;
  match: MatchScore;
  /** Points won and lost this session (trainers have no match score). */
  tally: { won: number; lost: number };
  /** Your footwork grades this session. */
  foot: { meet: Grade[]; recover: Grade[] };
}

export interface FlowConfig {
  /** The engine meets the ball for you at the suggested spot (Placement / Selection trainers). */
  autoMeet: boolean;
  /** The engine plays your shot so you only position and recover. */
  autoHit: boolean;
  /** Record meet and recovery grades to the Positioning tracker. */
  trackFootwork: boolean;
  /** Trainers have no match score or session log. */
  scored: boolean;
}

export type PointEffect = { kind: 'drill'; trainer: 'positioning'; category: DrillCategory; grade: DrillGrade } | { kind: 'log'; entry: PointLog };

export function newSession(pointStart: RallyState, match: MatchScore = newMatch(1, 'you')): PointSession {
  return { rally: pointStart, pointStart, replaying: false, match, tally: { won: 0, lost: 0 }, foot: { meet: [], recover: [] } };
}

/** A fresh point (or a replay of the last one) in the same session. */
export const withPoint = (s: PointSession, p: RallyState, replaying = false): PointSession => ({ ...s, rally: p, pointStart: replaying ? s.pointStart : p, replaying });

/** Play the steps the engine owns in this mode until it's your decision again. */
export function settle(state: RallyState, cfg: Pick<FlowConfig, 'autoMeet' | 'autoHit'>): RallyState {
  let next = state;
  for (let guard = 0; guard < 6; guard++) {
    if (cfg.autoMeet && next.phase === 'position' && next.incoming) {
      next = confirmPosition(next, hintPosition(next.incoming.path, next.you, next.youProfile, next.incoming.serve));
      continue;
    }
    if (cfg.autoHit && next.phase === 'decide' && next.ball) {
      const opts = yourOptions(next, GRADING_LENS);
      const b = next.ball;
      const nat = autoShot({ hitterY: b.contact.y, wing: b.wing, volleying: b.volleying, heightM: b.incoming.heightM, footwork: b.footwork });
      const o = opts.find((x) => x.shot === nat) ?? bestOption(opts);
      next = playYourShot(next, o.shot, o.heatmap.best.cell.id);
      continue;
    }
    break;
  }
  return next;
}

const DEFENSIVE = new Set(['stretched', 'backpedaling', 'jammed']);

/**
 * Move the session on to `incoming` (the engine's result for your decision): settles auto steps,
 * collects footwork grades, scores a finished point and says what to log.
 */
export function advance(s: PointSession, incoming: RallyState, cfg: FlowConfig): { session: PointSession; effects: PointEffect[]; ended: boolean } {
  const prev = s.rally;
  const next = settle(incoming, cfg);
  const effects: PointEffect[] = [];
  let { foot, tally, match } = s;

  if (!s.replaying) {
    const i = prev.shots.length - 1;
    const met = prev.phase === 'position' ? next.shots[i]?.positioning?.grade : undefined;
    const rec = prev.phase === 'recover' ? next.shots[i]?.recovery?.grade : undefined;
    if (met || rec) foot = { meet: met ? [...foot.meet, met] : foot.meet, recover: rec ? [...foot.recover, rec] : foot.recover };
    if (cfg.trackFootwork) {
      if (met) effects.push({ kind: 'drill', trainer: 'positioning', category: prev.incoming?.serve ? 'returns' : 'neutral', grade: gradeToDrill(met) });
      if (rec) effects.push({ kind: 'drill', trainer: 'positioning', category: DEFENSIVE.has(next.shots[i]?.footwork ?? '') ? 'defense' : 'neutral', grade: gradeToDrill(rec) });
    }
  }

  const ended = next.phase === 'over' && prev.phase !== 'over' && !!next.result;
  if (ended && !s.replaying) {
    const w: Who = next.result!.winner;
    tally = w === 'you' ? { ...tally, won: tally.won + 1 } : { ...tally, lost: tally.lost + 1 };
    if (cfg.scored) {
      // The score before this point, as players call it.
      effects.push({ kind: 'log', entry: pointLog(next, `${match.games[0]}–${match.games[1]}, ${pointLabel(match)}`, ARCHETYPES[next.archetype].label) });
      match = awardPoint(match, w);
    }
  }
  return { session: { ...s, rally: next, foot, tally, match }, effects, ended };
}
