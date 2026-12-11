import { describe, expect, it } from 'vitest';
import { COURT } from './courtGeometry';
import { PATTERNS, patternScore } from './drills/patterns';
import type { CategoryStats } from './drills/tracker';
import { zoneAt } from './drills/zones';
import { planToMarkdown, practicePlan } from './practicePlan';
import { lateToBall, newPoint, startPoint } from './rally/rally';
import { awardPoint, newMatch, pressureTip, type MatchScore, type Who } from './rally/scoring';
import type { LogEntry, TagId } from './rally/sessionLog';
import { DEFAULT_PROFILE } from './shotModels';

const L = COURT.halfLength;
const HW = COURT.halfSinglesWidth;

const point = (tags: TagId[], won = false): LogEntry => ({ kind: 'point', at: 'x', won, how: '', score: '', opponent: '', tags, footwork: [], shots: [] });
const stats = (category: CategoryStats['category'], accuracy: number, attempts = 10): CategoryStats => ({ category, attempts, go: 0, risky: 0, avoid: 0, accuracy });

describe('practice plan', () => {
  it('is a general plan with no data, framed by a warm-up and points', () => {
    const p = practicePlan([], {});
    expect(p.generic).toBe(true);
    expect(p.drills[0]!.id).toBe('warm-up');
    expect(p.drills[p.drills.length - 1]!.id).toBe('play-points');
    expect(p.minutes).toBe(p.drills.reduce((a, d) => a + d.minutes, 0));
  });

  it('puts your most frequent habits first, then weak trainer areas', () => {
    const log = [point(['late-recovery']), point(['late-recovery']), point(['double-fault'])];
    const p = practicePlan(log, { placement: [stats('returns', 0.3), stats('neutral', 0.9), stats('defense', 0.2, 2)] });
    const ids = p.drills.map((d) => d.id);
    expect(p.generic).toBe(false);
    expect(ids.slice(1, 4)).toEqual(['recover-bisector', 'kick-second', 'return-targets']);
    // Strong areas and areas with too few attempts are left out.
    expect(ids).not.toContain('seven-spots');
    expect(ids).not.toContain('defend-to-middle');
    expect(p.drills[1]!.why).toContain('2 times');
  });

  it('caps the focused drills and exports Markdown', () => {
    const log = (['late-recovery', 'poor-meet', 'late-contact', 'double-fault', 'rushed-net'] as TagId[]).map((t) => point([t]));
    const p = practicePlan(log, {}, 3);
    expect(p.drills).toHaveLength(5);
    const md = planToMarkdown(p, new Date('2026-12-11T10:00:00Z'));
    expect(md).toContain('# Practice plan · 2026-12-11');
    expect(md).toContain('## 2.');
    expect(md).toContain('- Cue:');
  });
});

describe('patterns', () => {
  const back = { x: 2, y: -L };
  const inside = { x: 2, y: -5 };
  const leftCorner = zoneAt({ x: -HW + 0.3, y: L - 0.5 }, 'spots')!;
  const rightCorner = zoneAt({ x: HW - 0.3, y: L - 0.5 }, 'spots')!;
  const deepMiddle = zoneAt({ x: 0, y: L - 0.5 }, 'spots')!;

  it('crosscourt from the back, down the line once you move in', () => {
    const p = PATTERNS['cross-then-line'];
    // From the right side, the left corner is crosscourt (4); the right corner is down the line (6).
    expect(p.check({ from: back, zone: leftCorner }, null).ok).toBe(true);
    expect(p.check({ from: back, zone: rightCorner }, null).ok).toBe(false);
    expect(p.check({ from: inside, zone: rightCorner }, null).ok).toBe(true);
    expect(p.next(back, null)).toContain('crosscourt');
  });

  it('neutralise deep through the middle, then attack a corner', () => {
    const p = PATTERNS['deep-then-corner'];
    expect(p.check({ from: back, zone: deepMiddle }, null).ok).toBe(true);
    expect(p.check({ from: back, zone: leftCorner }, null).ok).toBe(false);
    expect(p.check({ from: { x: 0, y: -9 }, zone: leftCorner }, null).ok).toBe(true);
  });

  it('corner to corner switches sides every shot', () => {
    const p = PATTERNS['corner-to-corner'];
    const first = { from: back, zone: leftCorner };
    expect(p.check(first, null).ok).toBe(true);
    expect(p.check({ from: back, zone: deepMiddle }, null).ok).toBe(false);
    expect(p.check({ from: back, zone: rightCorner }, first).ok).toBe(true);
    expect(p.check({ from: back, zone: leftCorner }, first).ok).toBe(false);
    expect(p.next(back, first)).toContain('right');
  });

  it('scores a point as the share of shots on pattern', () => {
    expect(patternScore([])).toBeNull();
    expect(patternScore([{ ok: true, wanted: '' }, { ok: false, wanted: '' }])).toBe(0.5);
  });
});

describe('pressure tips', () => {
  const play = (s: MatchScore, ...ws: Who[]) => ws.reduce(awardPoint, s);
  it('says play safe facing a big point and stay patient holding one', () => {
    expect(pressureTip(newMatch(1, 'you'))).toBeNull();
    const facing = pressureTip(play(newMatch(1, 'you'), 'opp', 'opp', 'opp'))!;
    expect(facing).toMatchObject({ who: 'opp', label: 'Break point', lens: 'high-percentage' });
    const holding = pressureTip(play(newMatch(1, 'you'), 'you', 'you', 'you'))!;
    expect(holding).toMatchObject({ who: 'you', label: 'Game point', lens: null });
  });
});

describe('shot clock', () => {
  it('loses the point when time runs out while you position', () => {
    const st = startPoint(newPoint({ seed: 21, difficulty: 'club', youProfile: DEFAULT_PROFILE, oppProfile: DEFAULT_PROFILE, server: 'opp', start: 'rally' }));
    expect(st.phase).toBe('position');
    const late = lateToBall(st);
    expect(late.phase).toBe('over');
    expect(late.result).toMatchObject({ winner: 'opp', kind: 'unreachable' });
    expect(late.result!.reason).toContain('shot clock');
    // Outside the position phase it does nothing.
    expect(lateToBall(late)).toBe(late);
  });
});
