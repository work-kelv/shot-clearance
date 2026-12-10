/**
 * Shot Selection trainer: pick the stroke / intent for the ball you are facing.
 * Coaching rules (the grade):
 *  - slice when stretched and low,
 *  - block when jammed or rushed by pace,
 *  - loop when deep behind the baseline,
 *  - drive or approach when balanced or stepping in on a waist-high or short ball.
 * The numbers shown (make % and how often the opponent gets to attack your reply) come from a small
 * situation model anchored on the heatmap engine's make probability for your natural stroke.
 */
import { COURT, netHeightAt } from '../courtGeometry';
import { computeHeatmap } from '../heatmapCalculator';
import { clamp } from '../mathUtils';
import type { PlayerProfile } from '../shotModels';
import { placementInput } from './placement';
import { CONTACT_HEIGHT, INTENT_LABEL, cardsOf, oppZone, type DrillGrade, type DrillScenario, type Intent } from './scenarios';

export interface Situation {
  low: boolean;
  high: boolean;
  stretched: boolean;
  jammed: boolean;
  backpedaling: boolean;
  steppingIn: boolean;
  rushed: boolean;
  /** Well behind the baseline. */
  deep: boolean;
  /** Inside the baseline (short ball). */
  inside: boolean;
  net: boolean;
  slowBall: boolean;
  /** Where the opponent is: in the service boxes, in no man's land, or pinned deep. */
  oppNet: boolean;
  oppMid: boolean;
  oppDeep: boolean;
}

export function situation(s: DrillScenario): Situation {
  const i = s.incoming;
  const y = s.contact.y;
  return {
    low: i.bounceHeight === 'low',
    high: i.bounceHeight === 'high',
    stretched: s.balance === 'stretched',
    jammed: s.balance === 'jammed' || i.timePressure === 'jammed',
    backpedaling: s.balance === 'backpedaling',
    steppingIn: s.balance === 'stepping-in',
    rushed: i.timePressure === 'rushed' || i.timePressure === 'jammed' || i.paceKmh >= 150,
    deep: y < -(COURT.halfLength + 1.2),
    inside: y > -10,
    net: s.volley === true || y > -5,
    slowBall: i.paceKmh < 100 && i.shotType !== '1st-serve',
    oppNet: oppZone(s) === 'net',
    oppMid: oppZone(s) === 'no-mans-land',
    oppDeep: oppZone(s) === 'deep',
  };
}

interface Odds {
  miss: number;
  attack: number;
}

/** Miss chance and chance the opponent attacks the reply, per intent, before anchoring. */
function odds(intent: Intent, q: Situation): Odds {
  const b = (c: boolean, v: number) => (c ? v : 0);
  // Time and no pace to borrow: a block just hands them a short ball.
  const calm = !q.rushed && !q.jammed && !q.net;
  switch (intent) {
    case 'drive':
      return {
        miss: 0.08 + b(q.low, 0.14) + b(q.high, 0.1) + b(q.stretched, 0.22) + b(q.stretched && q.rushed, 0.1) + b(q.jammed, 0.24) + b(q.rushed, 0.16) + b(q.deep, 0.08) + b(q.backpedaling, 0.1) + b(q.net, 0.3),
        attack:
          0.22 + b(q.deep, 0.08) + b(q.stretched, 0.1) - b(q.steppingIn || q.inside, 0.08) + b(q.net, 0.2) +
          // A pass: fine when set, a gift to the volleyer when stretched. Dipped at the feet of someone in no man's land.
          b(q.oppNet, 0.06) + b(q.oppNet && (q.stretched || q.deep || q.jammed), 0.3) - b(q.oppMid, 0.1) - b(q.oppDeep, 0.06),
      };
    case 'slice':
      return {
        miss: 0.07 + b(q.high, 0.1) + b(q.jammed, 0.1) + b(q.rushed, 0.06) + b(q.rushed && !q.low, 0.06) + b(q.net, 0.1),
        attack: 0.36 - b(q.low, 0.06) + b(q.high, 0.08) + b(q.inside, 0.12) + b(q.net, 0.1) - b(q.stretched, 0.04) + b(q.oppNet, 0.2) + b(q.oppDeep, 0.1),
      };
    case 'block':
      return {
        miss: 0.07 + b(q.slowBall && !q.net, 0.06) + b(q.stretched, 0.06) + b(q.high, 0.08) + b(q.low && !q.net, 0.06) + b(calm, 0.14),
        attack: 0.44 + b(q.slowBall && !q.net, 0.16) - b(q.rushed, 0.12) - b(q.net, 0.16) + b(calm, 0.16) + b(q.oppNet, 0.24) + b(q.oppNet && q.stretched, 0.1) - b(q.oppMid && q.rushed, 0.12) + b(q.oppDeep, 0.1),
      };
    case 'loop':
      return {
        miss: 0.06 + b(q.low, 0.14) + b(q.stretched, 0.26) + b(q.jammed, 0.3) + b(q.rushed, 0.14) + b(q.inside, 0.06) + b(q.net, 0.4),
        attack: 0.36 - b(q.deep || q.backpedaling, 0.14) + b(q.inside, 0.22) + b(q.net, 0.3) - b(q.high, 0.04) + b(q.oppNet, 0.3) + b(q.oppMid, 0.06) + b(q.oppDeep, 0.16),
      };
    case 'approach':
      return {
        miss: 0.1 + b(q.low, 0.06) + b(q.high, 0.06) + b(q.stretched, 0.22) + b(q.jammed, 0.2) + b(q.rushed, 0.14) + b(!q.inside, 0.12) + b(q.deep || q.backpedaling, 0.12) - b(q.steppingIn, 0.04) + b(q.net, 0.25),
        attack: 0.28 + b(!q.inside, 0.34) - b(q.steppingIn, 0.06) - b(q.oppDeep, 0.12) + b(q.oppNet, 0.3),
      };
    case 'lob':
      // Only worth it over a net player; against a baseliner it is a floater they can attack.
      return {
        miss: 0.14 + b(q.low, 0.06) + b(q.jammed, 0.2) + b(q.rushed, 0.06) + b(q.inside, 0.1) + b(q.net, 0.2),
        attack: q.oppNet ? 0.24 + b(q.rushed && !q.stretched, 0.06) : 0.6 - b(q.oppMid, 0.1),
      };
  }
}

export interface IntentOdds {
  intent: Intent;
  makePct: number;
  attackPct: number;
  /** make − 0.55 · attack: higher is better. */
  value: number;
}

/** Engine anchor: how hard this ball is for your natural stroke (1 = an easy rally ball). */
export function difficultyAnchor(s: DrillScenario, you: PlayerProfile, opp: PlayerProfile): number {
  const best = computeHeatmap(placementInput(s, you, opp, 'high-percentage')).best;
  return clamp(best.metrics.makeProb / 0.9, 0.75, 1);
}

export function intentOdds(s: DrillScenario, anchor = 1): IntentOdds[] {
  const q = situation(s);
  return cardsOf(s).map((intent) => {
    const o = odds(intent, q);
    const make = clamp((1 - o.miss) * anchor, 0.05, 0.96);
    const attack = clamp(o.attack, 0.05, 0.95);
    return { intent, makePct: Math.round(make * 100), attackPct: Math.round(attack * 100), value: make - 0.55 * attack };
  });
}

/** The rule that applies to this ball (one sentence). */
export function coachRule(s: DrillScenario): string {
  const q = situation(s);
  if (q.net) return 'At the net with a low ball: block it, compact and firm. No swing.';
  if (q.oppNet)
    return q.stretched || q.deep || q.jammed
      ? 'Under pressure against a net player → lob over them. A pass from here has to be perfect.'
      : 'Balanced against a net player → pass, low and hard, away from them.';
  if (q.oppMid && q.rushed) return 'They are closing in and you are rushed → chip it low at their feet.';
  if (q.oppMid) return "Opponent stuck in no man's land → drive it low at their feet so they have to volley up.";
  if (q.oppDeep && !q.stretched && !q.jammed) return 'Opponent pinned deep → step in and attack the open court, or come to the net.';
  if (q.stretched && q.low) return 'Stretched and low → slice. It reaches further and stays low.';
  if (q.jammed || (q.rushed && !q.low)) return 'Jammed or rushed by pace → block. Short swing, use their pace.';
  if (q.stretched && q.low === false) return 'Stretched and rushed → block it deep; save the big swing for a balanced ball.';
  if (q.deep || q.backpedaling) return 'Deep behind the baseline → loop it high and heavy to reset.';
  if (q.low && !q.inside) return 'Low ball from the baseline → slice it back low, or lift it with lots of margin.';
  if (q.inside && q.low) return 'Short and low with your weight forward → slice approach and follow it in.';
  return 'Balanced or stepping in on a waist-high ball → drive it (or approach if it is short).';
}

export interface SelectionResult {
  grade: DrillGrade;
  pick: Intent;
  best: Intent[];
  odds: IntentOdds[];
  rule: string;
}

export function gradeSelection(s: DrillScenario, pick: Intent, anchor = 1): SelectionResult {
  const odds = intentOdds(s, anchor);
  const best = cardsOf(s).filter((k) => s.cards[k] === 'go');
  return { grade: s.cards[pick] ?? 'avoid', pick, best, odds, rule: coachRule(s) };
}

export const describeIntent = (i: Intent) => INTENT_LABEL[i];

// ── Side-view arcs ───────────────────────────────────────────────────────────
export interface Arc {
  /** Height (m) at distance d (m) from contact. */
  h: (d: number) => number;
  length: number;
  netDist: number;
  netClearM: number;
}

const ARC_SHAPE: Record<Intent, { clear: number; depth: number }> = {
  drive: { clear: 1.0, depth: 9.6 },
  slice: { clear: 0.35, depth: 8.8 },
  block: { clear: 0.6, depth: 7.2 },
  loop: { clear: 2.6, depth: 10.6 },
  approach: { clear: 0.7, depth: 9.4 },
  lob: { clear: 4.6, depth: 10.8 },
};

/** A parabola from contact height, over the net with the intent's clearance, to its landing depth. */
export function intentArc(s: DrillScenario, intent: Intent): Arc {
  const shape = ARC_SHAPE[intent];
  const n = Math.max(1.5, -s.contact.y);
  const L = n + (s.volley ? Math.min(shape.depth, 7.5) : shape.depth);
  const h0 = s.volley ? 0.5 : s.balance === 'jammed' ? 0.85 : CONTACT_HEIGHT[s.incoming.bounceHeight];
  const hn = netHeightAt(s.contact.x * 0.5, 'singles') + shape.clear;
  // h(d) = h0 + a·d + c·d², with h(n) = hn and h(L) = 0.
  const c = (hn - h0 - ((0 - h0) * n) / L) / (n * n - n * L);
  const a = (0 - h0 - c * L * L) / L;
  return { h: (d) => h0 + a * d + c * d * d, length: L, netDist: n, netClearM: shape.clear };
}
