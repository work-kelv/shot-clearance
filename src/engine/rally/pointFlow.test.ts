import { describe, expect, it } from 'vitest';
import { DEFAULT_PROFILE } from '../shotModels';
import { hintPosition } from './ballPath';
import { advance, newSession, settle, withPoint, type FlowConfig } from './pointFlow';
import { confirmPosition, newPoint, startPoint, type RallyState } from './rally';

const point = (seed: number, start: 'serve' | 'rally' = 'rally') =>
  newPoint({ seed, difficulty: 'club', youProfile: DEFAULT_PROFILE, oppProfile: DEFAULT_PROFILE, server: 'opp', start });
const RALLY: FlowConfig = { autoMeet: false, autoHit: false, trackFootwork: false, scored: true };
const AUTO: FlowConfig = { autoMeet: true, autoHit: true, trackFootwork: true, scored: true };

/** Lose a point straight away: stand far from the ball. */
const loseNow = (st: RallyState) => confirmPosition(st, { x: -Math.sign(st.incoming!.path.bounce.x || 1) * 6, y: -1 });

describe('point flow', () => {
  it('scores a finished point once and logs it with the score before the point', () => {
    let s = newSession(point(11));
    s = advance(s, startPoint(s.rally), RALLY).session;
    const r = advance(s, loseNow(s.rally), RALLY);
    expect(r.ended).toBe(true);
    expect(r.session.match.points).toEqual([0, 1]);
    expect(r.session.tally).toEqual({ won: 0, lost: 1 });
    const log = r.effects.find((e) => e.kind === 'log');
    expect(log?.kind === 'log' && log.entry.score).toBe('0–0, 0–0');
    // Re-applying the finished state scores nothing more.
    const again = advance(r.session, r.session.rally, RALLY);
    expect(again.ended).toBe(false);
    expect(again.session.match.points).toEqual([0, 1]);
  });

  it('labels the log with the running score, not a stale one', () => {
    let s = newSession(point(11));
    for (let k = 0; k < 2; k++) {
      s = withPoint(s, point(11 + k));
      s = advance(s, startPoint(s.rally), RALLY).session;
      const r = advance(s, loseNow(s.rally), RALLY);
      s = r.session;
      const log = r.effects.find((e) => e.kind === 'log');
      expect(log?.kind === 'log' && log.entry.score).toBe(k === 0 ? '0–0, 0–0' : '0–0, 0–15');
    }
  });

  it('does not score, tally or log a replay', () => {
    let s = newSession(point(11));
    s = withPoint(s, s.pointStart, true);
    s = advance(s, startPoint(s.rally), RALLY).session;
    const r = advance(s, loseNow(s.rally), RALLY);
    expect(r.ended).toBe(true);
    expect(r.session.match.points).toEqual([0, 0]);
    expect(r.session.tally).toEqual({ won: 0, lost: 0 });
    expect(r.effects).toEqual([]);
  });

  it('trainers keep a tally but no match score or log', () => {
    let s = newSession(point(11));
    const cfg = { ...RALLY, scored: false };
    s = advance(s, startPoint(s.rally), cfg).session;
    const r = advance(s, loseNow(s.rally), cfg);
    expect(r.session.tally.lost).toBe(1);
    expect(r.session.match.points).toEqual([0, 0]);
    expect(r.effects.some((e) => e.kind === 'log')).toBe(false);
  });

  it('records footwork grades from the meet', () => {
    let s = newSession(point(5));
    s = advance(s, startPoint(s.rally), RALLY).session;
    const st = s.rally;
    const r = advance(s, confirmPosition(st, hintPosition(st.incoming!.path, st.you, st.youProfile, st.incoming!.serve)), { ...RALLY, trackFootwork: true });
    expect(r.session.foot.meet).toHaveLength(1);
    expect(r.effects.filter((e) => e.kind === 'drill')).toHaveLength(1);
  });

  it('settle plays the auto steps until it is your call again', () => {
    const st = settle(startPoint(point(9)), AUTO);
    // Auto meet and auto hit leave only recovery (or a finished point) to you.
    expect(['recover', 'over']).toContain(st.phase);
    expect(settle(startPoint(point(9)), RALLY).phase).toBe('position');
  });
});
