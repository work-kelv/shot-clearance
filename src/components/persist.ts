/**
 * Settings remembered between visits (localStorage). Every stored value goes through a parser, so
 * an old, edited or corrupt value falls back to the default instead of breaking the app.
 */
import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';

/** Turns a stored value into a valid one, or undefined to use the default. */
export type Parse<T> = (raw: unknown) => T | undefined;

const PREFIX = 'shot-clearance.settings.';

export function readStored<T>(key: string, fallback: T, parse: Parse<T>): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw === null) return fallback;
    return parse(JSON.parse(raw)) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeStored(key: string, value: unknown) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: keep the value for this visit.
  }
}

/** useState that is read from and saved to localStorage under `key`. */
export function usePersistentState<T>(key: string, fallback: T, parse: Parse<T>): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => readStored(key, fallback, parse));
  useEffect(() => writeStored(key, value), [key, value]);
  return [value, setValue];
}

// ── Parsers ──────────────────────────────────────────────────────────────────

export const oneOf =
  <T extends string | number>(values: readonly T[]): Parse<T> =>
  (raw) =>
    values.includes(raw as T) ? (raw as T) : undefined;

export const bool: Parse<boolean> = (raw) => (typeof raw === 'boolean' ? raw : undefined);

/** An object with these fields: each stored field is kept if its parser accepts it, else the default. */
export function shape<T extends object>(defaults: T, fields: { [K in keyof T]: Parse<T[K]> }): Parse<T> {
  return (raw) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
    const r = raw as Record<string, unknown>;
    const out = { ...defaults };
    for (const k of Object.keys(fields) as (keyof T)[]) {
      const v = fields[k](r[k as string]);
      if (v !== undefined) out[k] = v;
    }
    return out;
  };
}
