/**
 * Tennis scoring: points (0, 15, 30, 40, deuce, advantage), games, sets with a 7-point tiebreak at 6–6.
 * Service alternates every game; in a tiebreak the first server serves one point, then each player
 * serves two in turn. Pure functions.
 */
import type { ServeSide } from './serve';

export type Who = 'you' | 'opp';
export const other = (w: Who): Who => (w === 'you' ? 'opp' : 'you');
const ix = (w: Who) => (w === 'you' ? 0 : 1);

export interface MatchScore {
  /** 1 = one set, 3 = best of three. */
  bestOf: 1 | 3;
  /** Finished sets, [you, opp] games each. */
  sets: [number, number][];
  games: [number, number];
  points: [number, number];
  tiebreak: boolean;
  /** Server of the current game (outside tiebreaks). */
  server: Who;
  /** Who served first in the current tiebreak. */
  tbFirstServer: Who | null;
  winner: Who | null;
}

export function newMatch(bestOf: 1 | 3, firstServer: Who): MatchScore {
  return { bestOf, sets: [], games: [0, 0], points: [0, 0], tiebreak: false, server: firstServer, tbFirstServer: null, winner: null };
}

/** Who serves the next point. */
export function serverFor(s: MatchScore): Who {
  if (!s.tiebreak || !s.tbFirstServer) return s.server;
  const n = s.points[0] + s.points[1];
  return Math.floor((n + 1) / 2) % 2 === 0 ? s.tbFirstServer : other(s.tbFirstServer);
}

/** Even number of points played in the game → deuce court. */
export function sideFor(s: MatchScore): ServeSide {
  return (s.points[0] + s.points[1]) % 2 === 0 ? 'deuce' : 'ad';
}

const setsWon = (s: MatchScore, w: Who) => s.sets.filter((g) => g[ix(w)]! > g[1 - ix(w)]!).length;

export function awardPoint(s: MatchScore, w: Who): MatchScore {
  if (s.winner) return s;
  const i = ix(w);
  const o = 1 - i;
  const points = s.points.slice() as [number, number];
  points[i]++;
  const gameWon = s.tiebreak ? points[i]! >= 7 && points[i]! - points[o]! >= 2 : points[i]! >= 4 && points[i]! - points[o]! >= 2;
  if (!gameWon) return { ...s, points };

  const games = s.games.slice() as [number, number];
  games[i]++;
  const nextServer = s.tiebreak ? other(s.tbFirstServer ?? s.server) : other(s.server);
  const setWon = s.tiebreak || (games[i]! >= 6 && games[i]! - games[o]! >= 2);
  if (setWon) {
    const sets = [...s.sets, games];
    const next: MatchScore = { ...s, sets, games: [0, 0], points: [0, 0], tiebreak: false, tbFirstServer: null, server: nextServer };
    return setsWon(next, w) > s.bestOf / 2 ? { ...next, winner: w } : next;
  }
  if (games[0] === 6 && games[1] === 6) {
    return { ...s, games, points: [0, 0], tiebreak: true, tbFirstServer: nextServer, server: nextServer };
  }
  return { ...s, games, points: [0, 0], server: nextServer };
}

const CALL = ['0', '15', '30', '40'];

/** "30–15", "Deuce", "Ad You", or a tiebreak count; you first. */
export function pointLabel(s: MatchScore): string {
  const [a, b] = s.points;
  if (s.tiebreak) return `${a}–${b}`;
  if (a >= 3 && b >= 3) return a === b ? 'Deuce' : `Ad ${a > b ? 'You' : 'Opp'}`;
  return `${CALL[a]}–${CALL[b]}`;
}

/** Big moments: "Break point", "Set point", "Match point" (for whoever has it). */
export function pressureLabel(s: MatchScore): { who: Who; label: string } | null {
  for (const w of ['you', 'opp'] as Who[]) {
    const n = awardPoint(s, w);
    if (n.winner) return { who: w, label: 'Match point' };
    if (n.sets.length > s.sets.length) return { who: w, label: 'Set point' };
    if (n.games[ix(w)]! > s.games[ix(w)]!) return { who: w, label: s.tiebreak || w === serverFor(s) ? 'Game point' : 'Break point' };
  }
  return null;
}

/**
 * How a big point should change your risk: facing one, take the Safe lens (height, depth, margin)
 * and make them play; holding one, stick to your pattern and attack only a short ball.
 */
export function pressureTip(s: MatchScore): { who: Who; label: string; tip: string; lens: 'high-percentage' | null } | null {
  const p = pressureLabel(s);
  if (!p) return null;
  return p.who === 'opp'
    ? { ...p, tip: `${p.label} against you: play Safe. High over the net, deep, a metre inside the lines; make them hit one more ball.`, lens: 'high-percentage' }
    : { ...p, tip: `${p.label} for you: stay with your pattern. Attack only a short ball; a deep neutral ball is fine.`, lens: null };
}
