import { describe, expect, it } from 'vitest';
import { HEATMAP_MODES, type HeatmapMode, type HeatmapResult } from '../heatmapCalculator';
import { DEFAULT_PROFILE, autoShot } from '../shotModels';
import { bestZone, rateZones, zoneValues, type ZoneGridId } from '../drills/zones';
import { hintPosition } from './ballPath';
import { confirmPosition, confirmRecovery, newPoint, playYourShot, startPoint, yourOptions, type RallyState } from './rally';

/** A sensible player: meets the ball at the hint, plays its natural stroke at the best zone, recovers to the recommended spot. */
function playOut(seed: number, grid: ZoneGridId, opts: { start?: 'serve' | 'rally' } = {}): RallyState {
  let st = newPoint({
    seed,
    difficulty: 'club',
    youProfile: DEFAULT_PROFILE,
    oppProfile: DEFAULT_PROFILE,
    archetype: 'all-court',
    server: 'opp',
    pointIndex: seed,
    start: opts.start,
    oppZoneGrid: grid,
  });
  st = startPoint(st);
  for (let guard = 0; guard < 60 && st.phase !== 'over'; guard++) {
    if (st.phase === 'position' && st.incoming) {
      st = confirmPosition(st, hintPosition(st.incoming.path, st.you, st.youProfile, st.incoming.serve));
    } else if (st.phase === 'decide' && st.ball) {
      const b = st.ball;
      const nat = autoShot({ hitterY: b.contact.y, wing: b.wing, volleying: b.volleying, heightM: b.incoming.heightM, footwork: b.footwork });
      const maps = {} as Record<HeatmapMode, HeatmapResult>;
      for (const m of HEATMAP_MODES) {
        const os = yourOptions(st, m.id);
        maps[m.id] = (os.find((o) => o.shot === nat) ?? os[0]!).heatmap;
      }
      const target = bestZone(rateZones(maps, grid)).zone;
      const os = yourOptions(st, 'expected-value');
      const o = os.find((x) => x.shot === nat) ?? os[0]!;
      const aim = zoneValues(o.heatmap, grid).find((v) => v.zone.id === target.id)!.aim;
      st = playYourShot(st, o.shot, aim.cell.id, { zone: target.label });
    } else if (st.phase === 'recover' && st.recover) {
      st = confirmRecovery(st, st.recover.recommended);
    } else {
      throw new Error(`stuck in phase ${st.phase}`);
    }
  }
  return st;
}

describe('rally engine', () => {
  it('replays the same point exactly from the same seed and choices', () => {
    for (const seed of [7, 4242, 99001]) {
      const a = playOut(seed, 'spots');
      const b = playOut(seed, 'spots');
      expect(b.result).toEqual(a.result);
      expect(b.shots.map((s) => [s.by, s.shot, s.outcome, s.target])).toEqual(a.shots.map((s) => [s.by, s.shot, s.outcome, s.target]));
    }
  });

  it('always finishes a point with a winner and a reason', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const st = playOut(seed * 131, seed % 2 ? 'spots' : 'target', { start: seed % 3 ? 'serve' : 'rally' });
      expect(st.phase).toBe('over');
      expect(['you', 'opp']).toContain(st.result?.winner);
      expect(st.result?.reason.length).toBeGreaterThan(0);
    }
  });

  it('loses the point when you meet the ball out of reach', () => {
    let st = startPoint(newPoint({ seed: 11, difficulty: 'club', youProfile: DEFAULT_PROFILE, oppProfile: DEFAULT_PROFILE, server: 'opp', start: 'rally' }));
    expect(st.phase).toBe('position');
    // Stand at the far corner of your half, away from wherever the ball goes.
    const ball = st.incoming!.path.bounce;
    st = confirmPosition(st, { x: -Math.sign(ball.x || 1) * 6, y: -1 });
    expect(st.phase).toBe('over');
    expect(st.result).toMatchObject({ winner: 'opp', kind: 'unreachable' });
    // The footwork grade is still recorded on their shot.
    expect(st.shots[st.shots.length - 1]!.positioning).toBeDefined();
  });

  it('ignores steps from the wrong phase', () => {
    const st = newPoint({ seed: 3, difficulty: 'club', youProfile: DEFAULT_PROFILE, oppProfile: DEFAULT_PROFILE });
    expect(confirmPosition(st, { x: 0, y: -12 })).toBe(st);
  });
});

describe('opponent zone aim (tuning guard)', () => {
  // Measured at 21–22% (baseline without zones: 20%) over 500 points; the band catches drift from grid or tuning changes.
  it.each<ZoneGridId>(['spots', 'target'])('keeps the opponent rally miss rate in band on %s', (grid) => {
    let shots = 0;
    let misses = 0;
    let length = 0;
    const N = 150;
    for (let seed = 1; seed <= N; seed++) {
      const st = playOut(seed * 977, grid);
      length += st.shots.length;
      for (const s of st.shots) {
        if (s.by !== 'opp' || s.shot === 'serve') continue;
        shots++;
        if (s.outcome !== 'in') misses++;
      }
    }
    const rate = misses / shots;
    expect(rate).toBeGreaterThan(0.14);
    expect(rate).toBeLessThan(0.28);
    expect(length / N).toBeGreaterThan(2.5);
  }, 120_000);
});
