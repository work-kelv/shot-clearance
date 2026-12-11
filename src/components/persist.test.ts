import { describe, expect, it } from 'vitest';
import { bool, oneOf, shape } from './persist';
import { cleanEntry } from './sessionStore';
import { isAttempt } from './drills/drillStore';

describe('settings parsers', () => {
  const parse = shape({ size: 'm' as 'm' | 'l', on: false }, { size: oneOf(['m', 'l'] as const), on: bool });

  it('keeps valid fields and defaults the rest', () => {
    expect(parse({ size: 'l', on: true })).toEqual({ size: 'l', on: true });
    expect(parse({ size: 'xxl', on: 'yes' })).toEqual({ size: 'm', on: false });
    // Fields from an older version are dropped; new fields get their defaults.
    expect(parse({ size: 'l', legacy: 1 })).toEqual({ size: 'l', on: false });
  });

  it('rejects values that are not objects', () => {
    expect(parse(null)).toBeUndefined();
    expect(parse([1, 2])).toBeUndefined();
    expect(parse('l')).toBeUndefined();
  });

  it('oneOf accepts numbers too', () => {
    expect(oneOf([1, 3] as const)(3)).toBe(3);
    expect(oneOf([1, 3] as const)(5)).toBeUndefined();
  });
});

describe('stored logs', () => {
  it('cleans session log entries and drops broken ones', () => {
    expect(cleanEntry({ kind: 'note', at: 'x', text: 'hi', tags: ['late-recovery', 'not-a-tag'] })).toEqual({ kind: 'note', at: 'x', text: 'hi', tags: ['late-recovery'] });
    const p = cleanEntry({ kind: 'point', at: 'x', won: true, tags: [], footwork: ['good', 'bogus'] });
    expect(p).toMatchObject({ kind: 'point', how: '', score: '', footwork: ['good'], shots: [] });
    expect(cleanEntry({ kind: 'point', at: 'x', won: true })).toBeNull();
    expect(cleanEntry({ kind: 'other', at: 'x', tags: [] })).toBeNull();
    expect(cleanEntry(42)).toBeNull();
  });

  it('accepts only drill attempts in the current shape', () => {
    const ok = { trainer: 'placement', category: 'neutral', scenario: 'live', grade: 'go', at: 'x' };
    expect(isAttempt(ok)).toBe(true);
    expect(isAttempt({ ...ok, grade: 'great' })).toBe(false);
    expect(isAttempt({ ...ok, category: 'volleys' })).toBe(false);
    expect(isAttempt({ ...ok, at: undefined })).toBe(false);
  });
});
