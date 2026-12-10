/** Drill attempts in localStorage (accuracy tracker), with a subscribe API for React. */
import { useSyncExternalStore } from 'react';
import type { DrillAttempt } from '../../engine/drills/tracker';

const KEY = 'shotclearance.drills.v1';
const MAX = 1500;
let cache: DrillAttempt[] | null = null;
const listeners = new Set<() => void>();

function read(): DrillAttempt[] {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    cache = Array.isArray(parsed) ? (parsed as DrillAttempt[]) : [];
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
