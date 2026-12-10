/** Drill accuracy by trainer and category, and a "next drill" picker that leans toward weak areas. */
import { CATEGORY_ORDER, type DrillCategory, type DrillGrade, type DrillScenario } from './scenarios';

export type TrainerId = 'positioning' | 'placement' | 'selection';
export const TRAINER_LABEL: Record<TrainerId, string> = {
  positioning: 'Positioning',
  placement: 'Placement',
  selection: 'Shot Selection',
};

export interface DrillAttempt {
  trainer: TrainerId;
  category: DrillCategory;
  /** Base scenario id (variations share it). */
  scenario: string;
  grade: DrillGrade;
  at: string;
}

export interface CategoryStats {
  category: DrillCategory;
  attempts: number;
  go: number;
  risky: number;
  avoid: number;
  /** 0–1 over the last RECENT attempts: Go = 1, Risky = ½. Null before any attempt. */
  accuracy: number | null;
}

const RECENT = 12;
export const gradePoints = (g: DrillGrade) => (g === 'go' ? 1 : g === 'risky' ? 0.5 : 0);

export function categoryStats(log: DrillAttempt[], trainer: TrainerId): CategoryStats[] {
  return CATEGORY_ORDER.map((category) => {
    const mine = log.filter((a) => a.trainer === trainer && a.category === category);
    const recent = mine.slice(-RECENT);
    const count = (g: DrillGrade) => mine.filter((a) => a.grade === g).length;
    return {
      category,
      attempts: mine.length,
      go: count('go'),
      risky: count('risky'),
      avoid: count('avoid'),
      accuracy: recent.length ? recent.reduce((s, a) => s + gradePoints(a.grade), 0) / recent.length : null,
    };
  });
}

/** The category to practise next: weakest accuracy first, untried counts as middling. */
export function weakestCategory(stats: CategoryStats[], allowed: DrillCategory[]): DrillCategory | null {
  const tried = stats.filter((s) => allowed.includes(s.category) && s.attempts > 0);
  if (!tried.length) return null;
  return tried.reduce((a, b) => ((b.accuracy ?? 0.5) < (a.accuracy ?? 0.5) ? b : a)).category;
}

/**
 * Pick the next drill: categories are weighted by how much you miss there (plus a floor so strong
 * areas still come up), then the least recently seen scenario in that category.
 */
export function pickNext(
  pool: DrillScenario[],
  log: DrillAttempt[],
  trainer: TrainerId,
  currentId: string | null,
  rand: () => number = Math.random,
): DrillScenario {
  const stats = categoryStats(log, trainer);
  const cats = CATEGORY_ORDER.filter((c) => pool.some((s) => s.category === c));
  const weight = (c: DrillCategory) => 0.2 + (1 - (stats.find((s) => s.category === c)?.accuracy ?? 0.5));
  const total = cats.reduce((s, c) => s + weight(c), 0);
  let r = rand() * total;
  let cat = cats[cats.length - 1]!;
  for (const c of cats) {
    r -= weight(c);
    if (r <= 0) {
      cat = c;
      break;
    }
  }
  const base = (id: string) => id.split('~')[0];
  const lastSeen = (id: string) => {
    for (let i = log.length - 1; i >= 0; i--) if (log[i]!.trainer === trainer && log[i]!.scenario === id) return i;
    return -1;
  };
  const options = pool.filter((s) => s.category === cat && s.id !== (currentId && base(currentId)));
  const list = options.length ? options : pool.filter((s) => s.id !== (currentId && base(currentId)));
  return list.reduce((a, b) => (lastSeen(b.id) < lastSeen(a.id) ? b : a), list[0] ?? pool[0]!);
}
