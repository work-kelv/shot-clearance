/** One-sentence coaching on how a point was won or lost. */
import { FOOTWORK_LABEL } from '../shotModels';
import type { PlayShot, RallyState } from './rally';

const pct = (p: number) => `${Math.round(p * 100)}%`;
const name = (s: PlayShot) => s.shotLabel.split(' (')[0]!.replace(/^Semi-Western |^Eastern |^Western |^Continental /, '');
const dir = (d: string) => d.toLowerCase();

export function turningPoint(state: RallyState): string | null {
  const r = state.result;
  if (!r) return null;
  // Footwork first: a poor position or recovery usually decides the point before the shot does.
  if (r.winner === 'opp') {
    const foot = footworkLesson(state);
    if (foot) return foot;
  }
  const shots = state.shots;
  const last = shots[shots.length - 1];
  const mine = shots.filter((s) => s.by === 'you' && s.best);
  const lastMine = mine[mine.length - 1];
  const worst = mine.reduce<PlayShot | null>((w, s) => {
    const gap = (s.best!.pointWinProb - s.pointWinProb);
    return !w || gap > w.best!.pointWinProb - w.pointWinProb ? s : w;
  }, null);

  const myServes = shots.filter((s) => s.by === 'you' && s.shot === 'serve');
  const myServe = myServes[myServes.length - 1];
  switch (r.kind) {
    case 'ace':
      return `Ace ${myServe ? dir(myServe.directionLabel) : ''}: placement plus pace beat their reach from the return position.`;
    case 'double-fault':
      if (r.winner === 'opp' && myServe) {
        return `Double fault: that second serve had ${pct(myServe.makeProb)} to go in. On second serves use kick and aim at least 0.6 m inside the lines.`;
      }
      return 'A free point from their double fault: nothing to fix, just stay ready.';
    case 'limit':
      return 'A marathon rally: you kept finding safe enough targets every ball.';
    case 'unforced-error':
      if (last?.by === 'you' && last.best) {
        const fw = FOOTWORK_LABEL[last.footwork].toLowerCase();
        if (last.grade === 'great' || last.grade === 'good') {
          return `The ${name(last)} ${dir(last.directionLabel)} was a sound choice (${pct(last.makeProb)} to land while ${fw}); this miss is the percentages, not the decision.`;
        }
        return `Going ${dir(last.directionLabel)} with the ${name(last)} while ${fw} gave you only ${pct(last.makeProb)} to land it; ${dir(last.best.directionLabel)} with the ${last.best.shotLabel.split(' (')[0]} kept ${pct(last.best.pointWinProb)} chance to win the point.`;
      }
      if (lastMine) {
        return `They missed under pressure: your ${name(lastMine)} ${dir(lastMine.directionLabel)} (${pct(lastMine.pointWinProb)} win chance) made them play from an awkward spot.`;
      }
      if (state.server === 'you' && myServe) return `Your serve ${dir(myServe.directionLabel)} forced a weak return and they missed it.`;
      return 'They missed on their own.';
    case 'winner':
    case 'forced-error':
      if (r.winner === 'you' && last?.by === 'you' && last.shot === 'serve') {
        return `Service winner ${dir(last.directionLabel)}: they reached it but couldn't control the return. Serve to the backhand to get more of these.`;
      }
      if (r.winner === 'you' && lastMine) {
        const better = lastMine.grade !== 'great' && lastMine.best ? ` (${dir(lastMine.best.directionLabel)} was even better at ${pct(lastMine.best.pointWinProb)})` : '';
        return `Your ${name(lastMine)} ${dir(lastMine.directionLabel)} ended it: ${pct(lastMine.pointWinProb)} win chance from that ball${better}.`;
      }
      break;
    case 'unreachable':
      break;
  }
  // Lost on their ball: was it your recovery or an earlier choice?
  const rec = lastMine?.recovery;
  if (rec && rec.offByM > 1) {
    return `You recovered ${rec.offByM.toFixed(1)} m away from the best spot after your ${name(lastMine!)}, which opened the gap they hit into.`;
  }
  if (worst && worst.best && worst.best.pointWinProb - worst.pointWinProb > 0.08) {
    return `Turning point: your ${name(worst)} ${dir(worst.directionLabel)} (${pct(worst.pointWinProb)} win chance) handed them the initiative; ${dir(worst.best.directionLabel)} was ${pct(worst.best.pointWinProb)}.`;
  }
  if (!lastMine && state.server === 'you') return 'Their return beat you: after serving, recover to the middle of the returns they can hit, not where you landed.';
  if (!lastMine) return 'Their serve did the damage: start a step closer to where it was going, or step in earlier on the rise.';
  return 'You made good choices; they simply found a better ball this time.';
}

const STAGE_WORD = { air: 'on the volley', rising: 'on the rise', peak: 'at the top', falling: 'as it dropped' } as const;

/** The worst footwork decision of the point, if it was poor or only OK. */
export function footworkLesson(state: RallyState): string | null {
  let worst: { rank: number; text: string } | null = null;
  const rank = { great: 3, good: 2, ok: 1, poor: 0 } as const;
  for (const s of state.shots) {
    const p = s.positioning;
    if (p && rank[p.grade] <= 1) {
      const m = p.mine;
      const b = p.bestPreview;
      const text =
        m && b
          ? m.reachable
            ? `Footwork: you met their ${s.shot === 'serve' ? 'serve' : 'ball'} ${STAGE_WORD[m.stage]} at ${m.heightM.toFixed(1)} m, ${FOOTWORK_LABEL[m.footwork].toLowerCase()}; the better spot took it ${STAGE_WORD[b.stage]} at ${b.heightM.toFixed(1)} m on your ${b.wing}, ${FOOTWORK_LABEL[b.footwork].toLowerCase()}.`
            : `Footwork: the ball was out of reach from the spot you chose; the better spot took it ${STAGE_WORD[b.stage]} at ${b.heightM.toFixed(1)} m on your ${b.wing}.`
          : 'Footwork: you set up in the wrong place for that ball.';
      if (!worst || rank[p.grade] < worst.rank) worst = { rank: rank[p.grade], text };
    }
    const rec = s.recovery;
    if (rec && rank[rec.grade] <= 1) {
      const text = `Recovery: after your ${name(s)} you stopped ${rec.offByM.toFixed(1)} m from the best spot you could reach, the middle of their possible replies, which opened the court for them.`;
      if (!worst || rank[rec.grade] < worst.rank) worst = { rank: rank[rec.grade], text };
    }
  }
  return worst?.text ?? null;
}
