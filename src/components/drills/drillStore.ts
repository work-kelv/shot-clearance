/** Drill attempts in localStorage (accuracy tracker), with a subscribe API for React. */
import { useSyncExternalStore } from 'react';
import type { DrillAttempt } from '../../engine/drills/tracker';
import { CATEGORY_ORDER } from '../../engine/drills/scenarios';

const KEY = 'shotclearance.drills.v1';
const MAX = 1500;
let cache: DrillAttempt[] | null = null;

const TRAINERS = ['positioning', 'placement', 'selection'];
const GRADES = ['go', 'risky', 'avoid'];

/** A stored attempt in the current shape, or false to skip it. */
export function isAttempt(raw: unknown): raw is DrillAttempt {
  if (!raw || typeof raw !== 'object') return false;
  const a = raw as Record<string, unknown>;
  return TRAINERS.includes(a.trainer as string) && GRADES.includes(a.grade as string) && (CATEGORY_ORDER as string[]).includes(a.category as string) && typeof a.scenario === 'string' && typeof a.at === 'string';
}
const listeners = new Set<() => void>();

function read(): DrillAttempt[] {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    // Skip attempts an older version (or a hand edit) left in another shape.
    cache = Array.isArray(parsed) ? parsed.filter(isAttempt) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(entries: DrillAttempt[]) {
  cache = entries.slice(-MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // Storage full or blocked: keep this visit's attempts in memory.
  }
  listeners.forEach((l) => l());
}

export const drillLog = {
  all: read,
  append: (a: DrillAttempt) => write([...read(), a]),
  clear: (trainer?: DrillAttempt['trainer']) => write(trainer ? read().filter((a) => a.trainer !== trainer) : []),
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

export function useDrillLog(): DrillAttempt[] {
  return useSyncExternalStore(drillLog.subscribe, read, read);
}
