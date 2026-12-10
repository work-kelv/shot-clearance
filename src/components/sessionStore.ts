/** The session log in localStorage, with a tiny subscribe API for React (useSyncExternalStore). */
import { useSyncExternalStore } from 'react';
import type { LogEntry } from '../engine/rally/sessionLog';

const KEY = 'shotclearance.sessionLog.v1';
const MAX = 2000;
let cache: LogEntry[] | null = null;
const listeners = new Set<() => void>();

function read(): LogEntry[] {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    cache = Array.isArray(parsed) ? (parsed as LogEntry[]) : [];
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
