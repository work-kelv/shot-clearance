import { describe, expect, it } from 'vitest';
import { awardPoint, newMatch, pointLabel, pressureLabel, serverFor, sideFor, type MatchScore, type Who } from './scoring';

const play = (s: MatchScore, ...ws: Who[]) => ws.reduce(awardPoint, s);
const times = (w: Who, n: number): Who[] => Array.from({ length: n }, () => w);
/** Win `n` games for `w` from 0–0 in the current game. */
const games = (s: MatchScore, w: Who, n: number) => play(s, ...times(w, 4 * n));

describe('game scoring', () => {
  it('calls the score the way players do', () => {
    let s = newMatch(1, 'you');
    expect(pointLabel(s)).toBe('0–0');
    s = play(s, 'you', 'you', 'opp');
    expect(pointLabel(s)).toBe('30–15');
    s = play(s, 'opp', 'you', 'opp');
    expect(pointLabel(s)).toBe('Deuce');
    s = play(s, 'opp');
    expect(pointLabel(s)).toBe('Ad Opp');
    s = play(s, 'you');
    expect(pointLabel(s)).toBe('Deuce');
  });

  it('needs two clear points to win a game from deuce', () => {
    let s = play(newMatch(1, 'you'), 'you', 'you', 'you', 'opp', 'opp', 'opp');
    s = play(s, 'you');
    expect(s.games).toEqual([0, 0]);
    s = play(s, 'you');
    expect(s.games).toEqual([1, 0]);
    expect(s.points).toEqual([0, 0]);
  });

  it('switches server each game and side each point', () => {
    let s = newMatch(1, 'you');
    expect(serverFor(s)).toBe('you');
    expect(sideFor(s)).toBe('deuce');
    s = play(s, 'opp');
    expect(sideFor(s)).toBe('ad');
    s = games(newMatch(1, 'you'), 'you', 1);
    expect(serverFor(s)).toBe('opp');
  });
});

describe('sets and tiebreaks', () => {
  it('wins a set 6–4 and ends a best-of-1 match', () => {
    let s = newMatch(1, 'you');
    s = games(s, 'opp', 4);
    s = games(s, 'you', 5);
    expect(s.winner).toBeNull();
    s = games(s, 'you', 1);
    expect(s.sets).toEqual([[6, 4]]);
    expect(s.winner).toBe('you');
  });

  it('plays a tiebreak at 6–6 with the right serve order', () => {
    let s = newMatch(1, 'you');
    s = games(s, 'you', 5);
    s = games(s, 'opp', 6);
    s = games(s, 'you', 1);
    expect(s.games).toEqual([6, 6]);
    expect(s.tiebreak).toBe(true);
    const first = s.tbFirstServer!;
    const other: Who = first === 'you' ? 'opp' : 'you';
    // 1st point: first server; points 2–3: the other; points 4–5: first again.
    const order: Who[] = [];
    let t = s;
    for (let i = 0; i < 5; i++) {
      order.push(serverFor(t));
      t = play(t, i % 2 ? 'you' : 'opp');
    }
    expect(order).toEqual([first, other, other, first, first]);
    expect(pointLabel(t)).toBe('2–3');
  });

  it('needs 7 and two clear in the tiebreak', () => {
    let s = newMatch(1, 'you');
    s = games(s, 'you', 5);
    s = games(s, 'opp', 6);
    s = games(s, 'you', 1);
    s = play(s, ...times('you', 6), ...times('opp', 6));
    expect(s.winner).toBeNull();
    s = play(s, 'you');
    expect(s.winner).toBeNull();
    s = play(s, 'you');
    expect(s.sets).toEqual([[7, 6]]);
    expect(s.winner).toBe('you');
  });

  it('best of 3 needs two sets', () => {
    let s = newMatch(3, 'opp');
    s = games(s, 'you', 6);
    expect(s.winner).toBeNull();
    s = games(s, 'opp', 6);
    expect(s.winner).toBeNull();
    s = games(s, 'you', 6);
    expect(s.winner).toBe('you');
    expect(play(s, 'opp')).toBe(s);
  });
});

describe('pressure labels', () => {
  it('names break, set and match points', () => {
    // You serve; opp at 0–40 has break point.
    let s = play(newMatch(1, 'you'), 'opp', 'opp', 'opp');
    expect(pressureLabel(s)).toEqual({ who: 'opp', label: 'Break point' });
    s = play(newMatch(1, 'you'), 'you', 'you', 'you');
    expect(pressureLabel(s)).toEqual({ who: 'you', label: 'Game point' });
    // 5–0 to you in a best of 3: set point. In a best of 1: match point.
    const b3 = play(games(newMatch(3, 'you'), 'you', 5), 'you', 'you', 'you');
    expect(pressureLabel(b3)?.label).toBe('Set point');
    const b1 = play(games(newMatch(1, 'you'), 'you', 5), 'you', 'you', 'you');
    expect(pressureLabel(b1)?.label).toBe('Match point');
    expect(pressureLabel(newMatch(1, 'you'))).toBeNull();
  });
});
