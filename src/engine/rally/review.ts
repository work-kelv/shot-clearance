/**
 * Point review: after a point, step through each of your decisions (where you met the ball, which
 * zone you aimed at, where you recovered) and say what it cost in win chance and why.
 *
 * Every number comes from the same engine the rally was played with, so the review never disagrees
 * with the game. Win chance is the engine's chance of winning the point from that ball (grading lens).
 */
import { distance, type Vec2 } from '../courtGeometry';
import { HEATMAP_MODES, type CellResult, type HeatmapMode, type HeatmapResult } from '../heatmapCalculator';
import { bestOption } from '../recommend';
import { FOOTWORK_LABEL } from '../shotModels';
import type { PathStage, PositionGrade } from './ballPath';
import { GRADING_LENS, PLAY_TUNING, yourOptions, type BallToPlay, type RallyState } from './rally';
import { bestZone, cellsInZone, rateZones, zoneAt, type ZoneGridId, type ZoneRating } from '../drills/zones';
import { playbookNote } from '../drills/tactics';

export type ReviewKind = 'meet' | 'shot' | 'recover';
export type ReviewSeverity = 'good' | 'minor' | 'costly';
export type ReviewTag = 'positioning' | 'recovery' | 'missed-winner' | 'too-much' | 'low-percentage' | 'better-target' | 'good-choice' | 'winner' | 'unlucky';

export const TAG_LABEL: Record<ReviewTag, string> = {
  positioning: 'Positioning error',
  recovery: 'Poor recovery',
  'missed-winner': 'Missed winner',
  'too-much': 'Went for too much',
  'low-percentage': 'Low-percentage target',
  'better-target': 'Better target available',
  'good-choice': 'Good decision',
  winner: 'Point-winning choice',
  unlucky: 'Right choice, unlucky miss',
};

export interface ReviewStep {
  kind: ReviewKind;
  /** Draw the point up to and including this shot. */
  shotIndex: number;
  you: Vec2;
  opp: Vec2;
  severity: ReviewSeverity;
  tags: ReviewTag[];
  title: string;
  detail: string;
  /** Win chance you had from your choice, and from the best choice (0–1). */
  mineWin?: number;
  bestWin?: number;
  /** This is the decision that most decided a lost point. */
  decisive?: boolean;
  meet?: PositionGrade;
  zones?: { grid: ZoneGridId; ratings: ZoneRating[]; picked: string | null; finish: Record<string, number> };
  recovery?: { chosen: Vec2; recommended: Vec2; from: Vec2 };
}

const pct = (p: number) => `${Math.round(p * 100)}%`;
const pts = (p: number) => (Math.round(p * 100) === 1 ? '1 pt' : `${Math.round(p * 100)} pts`);
const STAGE: Record<PathStage, string> = { air: 'on the volley', rising: 'on the rise', peak: 'at the top', falling: 'as it dropped' };

/** Win chance from a ball: the best shot and target the engine finds (grading lens). */
function winFrom(state: RallyState, ball: BallToPlay, opp: Vec2): number {
  const opts = yourOptions({ ...state, ball, opp, phase: 'decide' }, GRADING_LENS);
  return opts.length ? bestOption(opts).heatmap.best.metrics.pointWinProb : 0;
}

/** Chance a ball to this target ends the point outright (winner or forced error), as the game rolls it. */
export function finishChance(c: CellResult): number {
  const m = c.metrics;
  const T = PLAY_TUNING;
  if (m.reachRatio > T.unreachableRatio) return m.makeProb;
  const win = m.reachRatio > T.winnerMinRatio ? m.winnerProb * T.winnerRollScale : 0;
  const forced = m.reachRatio > T.forcedErrorMinRatio ? m.forcedErrorProb * T.forcedErrorScale : 0;
  return m.makeProb * Math.min(1, win + (1 - win) * forced);
}

function zoneFinish(hm: HeatmapResult, ratings: ZoneRating[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of ratings) {
    const cells = cellsInZone(hm, r.zone);
    out[r.zone.id] = cells.length ? cells.reduce((a, c) => a + finishChance(c), 0) / cells.length : 0;
  }
  return out;
}

const severityOf = (lost: number): ReviewSeverity => (lost >= 0.1 ? 'costly' : lost >= 0.04 ? 'minor' : 'good');

export function reviewPoint(state: RallyState, grid: ZoneGridId): ReviewStep[] {
  const steps: ReviewStep[] = [];
  const shots = state.shots;
  const lastIdx = shots.length - 1;
  const lost = state.result?.winner === 'opp';

  shots.forEach((s, i) => {
    // ── Where you met their ball.
    if (s.by === 'opp' && s.positioning) {
      const pg = s.positioning;
      const reply = shots[i + 1]?.by === 'you' ? shots[i + 1] : undefined;
      const opp = reply?.ctx?.opp ?? s.from;
      let mineWin: number | undefined;
      let bestWin: number | undefined;
      const bp = pg.bestPreview;
      if (bp?.reachable && s.path) {
        const bestBall: BallToPlay = {
          contact: bp.contact,
          incoming: { speedKmh: s.path.speedKmh, spin: s.path.spin, heightM: bp.heightM },
          footwork: bp.footwork,
          wing: bp.wing,
          volleying: bp.volleying,
          stage: bp.stage,
        };
        bestWin = winFrom(state, bestBall, opp);
        mineWin = reply?.ctx ? winFrom(state, reply.ctx.ball, reply.ctx.opp) : 0;
      }
      const lostWin = mineWin !== undefined && bestWin !== undefined ? Math.max(0, bestWin - mineWin) : 0;
      const bad = pg.grade === 'poor' || pg.grade === 'ok';
      const severity: ReviewSeverity = pg.grade === 'poor' ? 'costly' : bad ? (lostWin >= 0.1 ? 'costly' : 'minor') : severityOf(lostWin);
      const mine = pg.mine;
      const how = (p: typeof mine) =>
        p && p.reachable ? `${p.volleying ? 'a volley' : `a ${p.wing}`} ${STAGE[p.stage]} at ${p.heightM.toFixed(1)} m, ${FOOTWORK_LABEL[p.footwork].toLowerCase()}` : 'out of reach';
      const off = distance(pg.chosen, pg.best);
      steps.push({
        kind: 'meet',
        shotIndex: i,
        you: pg.chosen,
        opp,
        severity,
        tags: severity === 'good' ? ['good-choice'] : ['positioning'],
        title: severity === 'good' ? 'Good position' : 'Positioning error',
        detail:
          severity === 'good'
            ? `${s.zone ? `They aimed ${s.zone.toLowerCase()}. ` : ''}You met it with ${how(mine)}${off > 0.3 ? `, ${off.toFixed(1)} m from the best spot (◆)` : ', right on the best spot'}.`
            : `${s.zone ? `They aimed ${s.zone.toLowerCase()}. ` : ''}${mine?.reachable ? `You took ${how(mine)}.` : "You couldn't reach it from there."} ${off.toFixed(1)} m away (◆) you'd have had ${how(bp)}${
                bestWin === undefined ? '' : lostWin >= 0.02 ? `, worth ${pts(lostWin)} of win chance` : ': a more comfortable ball, though the win chance barely moved'
              }.`,
        mineWin,
        bestWin,
        meet: pg,
      });
    }

    // ── Which zone you aimed at.
    if (s.by === 'you' && s.shot !== 'serve' && s.ctx) {
      const ctxState: RallyState = { ...state, ball: s.ctx.ball, opp: s.ctx.opp, phase: 'decide' };
      const maps = {} as Record<HeatmapMode, HeatmapResult>;
      for (const m of HEATMAP_MODES) {
        const opts = yourOptions(ctxState, m.id);
        maps[m.id] = (opts.find((o) => o.shot === s.shot) ?? opts[0]!).heatmap;
      }
      const ratings = rateZones(maps, grid);
      const best = bestZone(ratings);
      const finish = zoneFinish(maps[GRADING_LENS], ratings);
      const z = zoneAt(s.target, grid);
      const mine = z ? ratings.find((r) => r.zone.id === z.id)! : null;
      const mineWin = mine?.value.pointWinProb ?? 0;
      const bestWin = best.value.pointWinProb;
      const lostWin = Math.max(0, bestWin - mineWin);
      // The open-court zone: the best chance to end the point that still goes in often enough.
      const killer = ratings.filter((r) => r.value.makeProb >= 0.65).reduce<ZoneRating | null>((a, r) => (!a || finish[r.zone.id]! > finish[a.zone.id]! ? r : a), null);
      const myFinish = mine ? finish[mine.zone.id]! : 0;
      const tags: ReviewTag[] = [];
      let detail = '';
      const lastShot = i === lastIdx;
      if (!mine) {
        tags.push('low-percentage');
        detail = `That target was outside the court. ${best.zone.label} kept ${pct(bestWin)} win chance.`;
      } else if (killer && killer.zone.id !== mine.zone.id && finish[killer.zone.id]! >= 0.28 && finish[killer.zone.id]! - myFinish >= 0.15) {
        tags.push('missed-winner');
        detail = `${killer.zone.label} was open: ${pct(killer.value.makeProb)} in and ${pct(finish[killer.zone.id]!)} to end the point there. Your ${mine.zone.label.toLowerCase()} ended it ${pct(myFinish)} of the time.`;
      } else if (mine.value.makeProb < 0.6 && myFinish >= 0.12 && lostWin >= 0.03) {
        tags.push('too-much');
        detail = `Going for it to ${mine.zone.label.toLowerCase()}: only ${pct(mine.value.makeProb)} land in while ${FOOTWORK_LABEL[s.ctx.ball.footwork].toLowerCase()}. ${best.zone.label} kept ${pct(bestWin)} win chance instead of ${pct(mineWin)}.`;
      } else if (mine.value.makeProb < 0.55) {
        tags.push('low-percentage');
        detail = `${mine.zone.label} lands only ${pct(mine.value.makeProb)} of the time from that ball. ${best.zone.label} (${pct(best.value.makeProb)} in) was the better aim.`;
      }
      let severity: ReviewSeverity = tags.length ? (tags[0] === 'missed-winner' ? severityOf(Math.max(lostWin, 0.05)) : severityOf(Math.max(lostWin, 0.04))) : severityOf(lostWin);
      if (!tags.length && mine) {
        if (severity === 'good') {
          const ended = lastShot && state.result?.winner === 'you';
          const missedAnyway = lastShot && s.outcome !== 'in';
          tags.push(ended ? 'winner' : missedAnyway ? 'unlucky' : 'good-choice');
          detail = ended
            ? `${mine.zone.label} (${mine.rating}/100) won the point.`
            : missedAnyway
              ? `${mine.zone.label} was a sound aim (${pct(mine.value.makeProb)} in); this miss is the percentages, not the decision.`
              : `${mine.zone.label}: ${mine.rating}/100, ${pct(mine.value.makeProb)} in, ${pct(mineWin)} win chance.`;
        } else {
          tags.push('better-target');
          detail = `${mine.zone.label} (${mine.rating}/100) gave ${pct(mineWin)} win chance; ${best.zone.label} gave ${pct(bestWin)}.`;
        }
      }
      if (tags[0] === 'unlucky' || tags[0] === 'winner' || tags[0] === 'good-choice') severity = 'good';
      // The 7-spot playbook for where you hit from (a vocabulary, not the grade). Only on grids with spots.
      if (mine?.zone.spot || best.zone.spot) {
        const pb = playbookNote(mine?.zone ?? null, s.ctx.ball.contact);
        detail += ` ${pb.text}`;
      }
      steps.push({
        kind: 'shot',
        shotIndex: i,
        you: s.ctx.ball.contact,
        opp: s.ctx.opp,
        severity,
        tags,
        title: TAG_LABEL[tags[0]!],
        detail,
        mineWin,
        bestWin,
        zones: { grid, ratings, picked: mine?.zone.id ?? null, finish },
      });
    }

    // ── Where you recovered to.
    if (s.by === 'you' && s.recovery) {
      const r = s.recovery;
      const nextOpp = shots[i + 1];
      const beaten = lost && i + 1 === lastIdx && nextOpp?.by === 'opp' && (state.result?.kind === 'unreachable' || state.result?.kind === 'forced-error');
      const severity: ReviewSeverity = r.grade === 'poor' ? 'costly' : r.grade === 'ok' ? 'minor' : beaten && r.grade === 'good' ? 'minor' : 'good';
      steps.push({
        kind: 'recover',
        shotIndex: i,
        you: r.chosen,
        opp: s.continuation ?? s.ctx?.opp ?? state.opp,
        severity,
        tags: severity === 'good' ? ['good-choice'] : ['recovery'],
        title: severity === 'good' ? 'Good recovery' : 'Poor recovery',
        detail:
          severity === 'good'
            ? `You recovered ${r.offByM.toFixed(1)} m from the best spot (◆), splitting their angles.`
            : `You stopped ${r.offByM.toFixed(1)} m from the best spot (◆), which splits the angle of their replies.${beaten ? ' Their next ball went into the gap you left.' : ''}`,
        recovery: { chosen: r.chosen, recommended: r.recommended, from: s.continuation ?? state.opp },
      });
    }
  });

  // In a lost point, flag the costliest mistake (ties go to the later one) as the turning point.
  if (lost) {
    const rank = (st: ReviewStep) => (st.severity === 'costly' ? 2 : st.severity === 'minor' ? 1 : 0) + Math.max(0, (st.bestWin ?? 0) - (st.mineWin ?? 0));
    let top: ReviewStep | null = null;
    for (const st of steps) if (st.severity !== 'good' && (!top || rank(st) >= rank(top))) top = st;
    if (top) top.decisive = true;
  }
  return steps;
}

/** One line for the recap: what to take from the point. */
export function reviewSummary(steps: ReviewStep[]): string {
  const bad = steps.filter((s) => s.severity !== 'good');
  if (!steps.length) return 'No decisions of yours to review in this point.';
  if (!bad.length) return `All ${steps.length} of your decisions were sound.`;
  const counts = new Map<ReviewTag, number>();
  for (const s of bad) counts.set(s.tags[0]!, (counts.get(s.tags[0]!) ?? 0) + 1);
  const parts = [...counts.entries()].map(([t, n]) => `${n} × ${TAG_LABEL[t].toLowerCase()}`);
  return `${steps.length - bad.length} of ${steps.length} decisions sound; ${parts.join(', ')}.`;
}
