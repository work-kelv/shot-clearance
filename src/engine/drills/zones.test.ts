import { describe, expect, it } from 'vitest';
import { COURT } from '../courtGeometry';
import { DEFAULT_ZONE_GRID, ZONE_GRID_ORDER, isZoneGrid, zoneAt, zoneById, zonesFor } from './zones';
import { POSITIONS, playbookNote, positionAt, spotFor, spotTag } from './tactics';

const L = COURT.halfLength;
const HW = COURT.halfSinglesWidth;
const SL = COURT.serviceLineDepth;
const EPS = 1e-6;

describe.each(ZONE_GRID_ORDER)('zone grid %s', (grid) => {
  const zones = zonesFor(grid);

  it('tiles the singles half with no gaps or overlaps', () => {
    const area = zones.reduce((a, z) => a + (z.x1 - z.x0) * (z.y1 - z.y0), 0);
    expect(area).toBeCloseTo(2 * HW * L, 6);
    // Every sample point lands in exactly one zone.
    for (let x = -HW + 0.05; x < HW; x += 0.21) {
      for (let y = 0.05; y < L; y += 0.23) {
        const hits = zones.filter((z) => x > z.x0 + EPS && x < z.x1 - EPS && y > z.y0 + EPS && y < z.y1 - EPS);
        const onEdge = zones.some((z) => [z.x0, z.x1].some((e) => Math.abs(x - e) < EPS) || [z.y0, z.y1].some((e) => Math.abs(y - e) < EPS));
        if (!onEdge) expect(hits.length, `(${x.toFixed(2)}, ${y.toFixed(2)})`).toBe(1);
      }
    }
  });

  it('keeps aim boxes inside the zone lane and inside the court', () => {
    for (const z of zones) {
      if (!z.aim) continue;
      expect(z.aim.x0).toBeGreaterThan(-HW);
      expect(z.aim.x1).toBeLessThan(HW);
      expect(z.aim.y0).toBeGreaterThanOrEqual(z.y0 - EPS);
      expect(z.aim.y1).toBeLessThanOrEqual(z.y1 + EPS);
      expect(z.aim.x1).toBeGreaterThan(z.aim.x0);
    }
  });

  it('has unique ids that round-trip through zoneById and zoneAt', () => {
    expect(new Set(zones.map((z) => z.id)).size).toBe(zones.length);
    for (const z of zones) {
      expect(zoneById(z.id)).toBe(z);
      expect(zoneAt(z.center, grid)).toBe(z);
    }
  });

  it('is mirror-symmetric left to right', () => {
    for (const z of zones) {
      const m = zoneAt({ x: -z.center.x, y: z.center.y }, grid)!;
      expect(m.x0).toBeCloseTo(-z.x1, 6);
      expect(m.spot).toBe(z.spot);
    }
  });
});

describe('service line', () => {
  it('sits inside the Target grid T row, not on an edge', () => {
    const t = zoneAt({ x: 0, y: SL }, 'target')!;
    expect(t.label).toBe('The T');
    expect(t.y0).toBeLessThan(SL - 0.5);
    expect(t.y1).toBeGreaterThan(SL + 0.5);
  });

  it('splits spot 1 from spot 2 on the Spots grid', () => {
    expect(zoneAt({ x: 0, y: SL - 0.1 }, 'spots')!.spot).toBe('1');
    expect(zoneAt({ x: 0, y: SL + 0.1 }, 'spots')!.spot).toBe('2');
  });
});

describe('grid ids', () => {
  it('accepts only known grids, and old ids fall back to the default grid', () => {
    expect(isZoneGrid('spots')).toBe(true);
    expect(isZoneGrid('medium')).toBe(false);
    expect(isZoneGrid(undefined)).toBe(false);
    expect(zoneAt({ x: 0, y: -1 })).toBeNull();
    expect(zoneAt({ x: HW + 0.1, y: 5 })).toBeNull();
    expect(zoneById(`${DEFAULT_ZONE_GRID}:0-0`).grid).toBe(DEFAULT_ZONE_GRID);
  });
});

describe('tactics', () => {
  it('maps distance from the net to the five positions, in order', () => {
    expect(positionAt({ x: 0, y: -2 }).id).toBe('conclude');
    expect(positionAt({ x: 0, y: -6 }).id).toBe('attack');
    expect(positionAt({ x: 0, y: -9 }).id).toBe('maneuver');
    expect(positionAt({ x: 0, y: -L }).id).toBe('neutral');
    expect(positionAt({ x: 0, y: -(L + 4) }).id).toBe('deep');
    expect(positionAt({ x: 0, y: -40 }).id).toBe('deep');
    // Bands are contiguous and increasing.
    for (let i = 1; i < POSITIONS.length; i++) expect(POSITIONS[i]!.to).toBeGreaterThan(POSITIONS[i - 1]!.to);
  });

  it('reads a deep corner as crosscourt (4) or down the line (6) by where you hit from', () => {
    const left = zoneAt({ x: -HW + 0.3, y: L - 0.5 }, 'spots')!;
    expect(spotFor(left, { x: -3, y: 11 })).toBe('6');
    expect(spotFor(left, { x: 3, y: 11 })).toBe('4');
    // From the middle lane a corner counts as crosscourt.
    expect(spotFor(left, { x: -1, y: 11 })).toBe('4');
    expect(spotFor(left)).toBe('4');
    expect(spotTag(left, { x: -3, y: 11 })).toBe('spot 6 · down the line');
    expect(spotTag(zoneAt({ x: 0, y: 1 }, 'spots')!)).toBe('spot 7');
    expect(spotTag(zoneAt({ x: 0, y: 4 }, 'target')!)).toBe('');
  });

  it('counts the combined 1·2 zone as on the playbook when either spot is listed', () => {
    const t = zoneAt({ x: 0, y: SL }, 'target')!;
    // Attack lists 1 and 2.
    expect(playbookNote(t, { x: 0, y: 6 }).onPlan).toBe(true);
    // Deep lists 3 and 4 only.
    expect(playbookNote(t, { x: 0, y: L + 3 }).onPlan).toBe(false);
    expect(playbookNote(null, { x: 0, y: 6 }).spot).toBeNull();
  });
});
