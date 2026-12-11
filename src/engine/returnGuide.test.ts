import { describe, expect, it } from 'vitest';
import { COURT } from './courtGeometry';
import {
  RETURNS,
  SERVERS,
  SERVER_ORDER,
  SOURCES,
  matchupFit,
  matchupTip,
  returnById,
  returnerAt,
  serveLines,
  serverAt,
  targetBox,
  topServe,
  type CourtSide,
} from './returnGuide';

const L = COURT.halfLength;
const HW = COURT.halfSinglesWidth;

describe('return guide content', () => {
  it('has all 9 positions with copy', () => {
    expect(RETURNS).toHaveLength(9);
    expect(new Set(RETURNS.map((r) => r.id)).size).toBe(9);
    for (const r of RETURNS) {
      expect(r.advantages.length).toBeGreaterThan(20);
      expect(r.risks.length).toBeGreaterThan(20);
      expect(r.vs.length).toBeGreaterThan(20);
      expect(r.bestVs.length).toBeGreaterThan(0);
    }
  });

  it('serve mixes are shares that add up to 1, with the expected top serve', () => {
    for (const s of SERVER_ORDER) expect(Object.values(SERVERS[s].mix).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
    expect(topServe('close-t')).toBe('t');
    expect(topServe('edge')).toBe('wide');
  });

  it('rates matchups from the copy: listed = strong, neighbouring server spot = workable', () => {
    expect(matchupFit(returnById('inside-t'), 'close-t')).toBe('strong');
    expect(matchupFit(returnById('inside-t'), 'middle')).toBe('workable');
    expect(matchupFit(returnById('inside-t'), 'edge')).toBe('risky');
    expect(matchupFit(returnById('near-center'), 'middle')).toBe('strong');
    // Every server position has at least one strong return position, and the tip names one.
    for (const s of SERVER_ORDER) {
      expect(RETURNS.some((r) => matchupFit(r, s) === 'strong')).toBe(true);
      expect(matchupTip(returnById('inside-t'), s).length).toBeGreaterThan(20);
    }
    expect(matchupTip(returnById('deep-wide'), 'close-t')).toContain('Better here');
  });

  it('cites a source for every claim area', () => {
    expect(SOURCES.length).toBeGreaterThanOrEqual(6);
    for (const s of SOURCES) expect(s.url).toMatch(/^https:\/\//);
  });
});

describe('return guide geometry', () => {
  it.each<CourtSide>(['deuce', 'ad'])('every serve bounces in the %s box, and the ad court mirrors the deuce court', (side) => {
    const box = targetBox(side);
    for (const s of SERVER_ORDER) {
      const srv = serverAt(s, side);
      expect(srv.y).toBeGreaterThan(L);
      // The server stands on the opposite half from the target box.
      expect(Math.sign(srv.x)).toBe(side === 'deuce' ? -1 : 1);
      for (const r of RETURNS) {
        for (const l of serveLines(s, side, returnerAt(r, side))) {
          expect(l.bounce.x).toBeGreaterThanOrEqual(box.x0);
          expect(l.bounce.x).toBeLessThanOrEqual(box.x1);
          expect(l.bounce.y).toBeGreaterThan(box.y0);
          expect(l.bounce.y).toBeLessThan(box.y1);
        }
      }
    }
    const a = returnerAt(returnById('deep-wide'), 'deuce');
    const b = returnerAt(returnById('deep-wide'), 'ad');
    expect(b.x).toBeCloseTo(-a.x, 6);
  });

  it('puts the depth rows inside, near and deep, and the lanes wide to T', () => {
    expect(returnerAt(returnById('inside-center'), 'deuce').y).toBeGreaterThan(-L);
    expect(returnerAt(returnById('near-center'), 'deuce').y).toBeLessThan(-L);
    expect(returnerAt(returnById('deep-center'), 'deuce').y).toBeLessThan(-(L + 3));
    const wide = returnerAt(returnById('near-wide'), 'deuce').x;
    const t = returnerAt(returnById('near-t'), 'deuce').x;
    expect(wide).toBeGreaterThan(t);
    expect(wide).toBeLessThan(HW + 1);
  });

  it('the wide angle tightens as the server moves toward the T', () => {
    const angle = (s: 'close-t' | 'edge') => {
      const w = serveLines(s, 'deuce', { x: 2, y: -L }).find((l) => l.kind === 'wide')!;
      return Math.atan2(w.after.x - w.bounce.x, w.bounce.y - w.after.y);
    };
    expect(angle('edge')).toBeGreaterThan(angle('close-t'));
  });
});
