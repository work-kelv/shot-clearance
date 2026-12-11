/** The session log in localStorage, with a tiny subscribe API for React (useSyncExternalStore). */
import { useSyncExternalStore } from 'react';
import type { Grade } from '../engine/rally/ballPath';
import { TAGS, type LogEntry, type TagId } from '../engine/rally/sessionLog';

const KEY = 'shotclearance.sessionLog.v1';
const MAX = 2000;
let cache: LogEntry[] | null = null;

const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');
const GRADES: readonly Grade[] = ['great', 'good', 'ok', 'poor'];
const grades = (v: unknown): Grade[] => (Array.isArray(v) ? v.filter((g): g is Grade => GRADES.includes(g)) : []);

/** A stored entry in the current shape (unknown tags dropped), or null to skip it. */
export function cleanEntry(raw: unknown): LogEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const e = raw as Record<string, unknown>;
  if (typeof e.at !== 'string' || !strings(e.tags)) return null;
  const tags = e.tags.filter((t): t is TagId => t in TAGS);
  if (e.kind === 'note') return typeof e.text === 'string' ? { kind: 'note', at: e.at, text: e.text, tags } : null;
  if (e.kind !== 'point' || typeof e.won !== 'boolean') return null;
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  return {
    kind: 'point',
    at: e.at,
    won: e.won,
    how: str(e.how),
    score: str(e.score),
    opponent: str(e.opponent),
    tags,
    footwork: grades(e.footwork),
    shots: grades(e.shots),
  };
}
const listeners = new Set<() => void>();

function read(): LogEntry[] {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    // Skip anything an older version (or a hand edit) left in a shape this one can't show.
    cache = Array.isArray(parsed) ? parsed.map(cleanEntry).filter((e): e is LogEntry => e !== null) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(entries: LogEntry[]) {
  cache = entries.slice(-MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // Storage full or blocked: keep the in-memory log for this visit.
  }
  listeners.forEach((l) => l());
}

export const sessionLog = {
  all: read,
  append: (e: LogEntry) => write([...read(), e]),
  remove: (at: string) => write(read().filter((e) => e.at !== at)),
  clear: () => write([]),
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

export function useSessionLog(): LogEntry[] {
  return useSyncExternalStore(sessionLog.subscribe, read, read);
}

export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
