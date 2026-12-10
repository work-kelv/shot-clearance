/**
 * Session reflection log: each played point is tagged automatically from the graded decisions
 * (footwork first, then shot choice), plus notes you add yourself. Frequent tags become 2–3
 * on-court focus cues for your next hit. Pure functions; storage lives in the UI.
 */
import type { Grade, RallyState } from './rally';

export type TagId =
  | 'late-recovery'
  | 'poor-meet'
  | 'late-contact'
  | 'stretched-dtl'
  | 'low-percentage'
  | 'unforced-error'
  | 'double-fault'
  | 'rushed-net'
  | 'short-under-pressure'
  | 'missed-plus1'
  | 'good-recovery'
  | 'good-meet'
  | 'good-choice';

export interface TagInfo {
  label: string;
  /** Mistakes become focus cues; strengths are shown as what's working. */
  kind: 'mistake' | 'strength';
  cue: string;
}

export const TAGS: Record<TagId, TagInfo> = {
  'late-recovery': {
    label: 'Recovered late / to the wrong spot',
    kind: 'mistake',
    cue: 'After every shot, split-step on the bisector of their angles (not the centre mark) before they hit.',
  },
  'poor-meet': {
    label: 'Poor spot to meet the ball',
    kind: 'mistake',
    cue: 'Read the bounce early and move first: aim to meet the ball an arm’s length away at waist height.',
  },
  'late-contact': {
    label: 'Let the ball drop / late contact',
    kind: 'mistake',
    cue: 'Step in: take the ball at the top of the bounce or on the rise instead of letting it drop.',
  },
  'stretched-dtl': {
    label: 'Went down the line while stretched',
    kind: 'mistake',
    cue: 'When stretched wide, go crosscourt high and deep; save down the line for balanced balls.',
  },
  'low-percentage': {
    label: 'Low-percentage target',
    kind: 'mistake',
    cue: 'Aim about a metre inside the lines; pick Go targets unless the ball is short and you are set.',
  },
  'unforced-error': {
    label: 'Unforced error',
    kind: 'mistake',
    cue: 'In neutral rallies add net clearance: aim a metre over the tape and let topspin bring it down.',
  },
  'double-fault': {
    label: 'Double fault',
    kind: 'mistake',
    cue: 'Second serve: kick, aimed at the body or backhand, at least 0.6 m inside the lines.',
  },
  'rushed-net': {
    label: 'Rushed the net without depth',
    kind: 'mistake',
    cue: 'Only approach off short balls, and hit the approach deep to the backhand before closing in.',
  },
  'short-under-pressure': {
    label: 'Hit short under pressure',
    kind: 'mistake',
    cue: 'Under pressure, play height and depth: a high deep ball buys you time to recover.',
  },
  'missed-plus1': {
    label: 'Wasted the serve +1',
    kind: 'mistake',
    cue: 'Plan your serve +1: serve wide, then hit the first forehand into the open court.',
  },
  'good-recovery': { label: 'Great recovery', kind: 'strength', cue: '' },
  'good-meet': { label: 'Great spot to meet the ball', kind: 'strength', cue: '' },
  'good-choice': { label: 'Great shot choice', kind: 'strength', cue: '' },
};

/** Tags you can add yourself when logging a note. */
export const MANUAL_TAGS: TagId[] = ['stretched-dtl', 'rushed-net', 'late-recovery', 'late-contact', 'short-under-pressure', 'unforced-error', 'double-fault', 'missed-plus1'];

export interface PointLog {
  kind: 'point';
  at: string;
  won: boolean;
  how: string;
  score: string;
  opponent: string;
  tags: TagId[];
  footwork: Grade[];
  shots: Grade[];
}

export interface NoteLog {
  kind: 'note';
  at: string;
  text: string;
  tags: TagId[];
}

export type LogEntry = PointLog | NoteLog;

const bad = (g: Grade) => g === 'ok' || g === 'poor';

/** Tag a finished point from its graded decisions. */
export function tagPoint(state: RallyState): TagId[] {
  const tags = new Set<TagId>();
  const r = state.result;
  for (const s of state.shots) {
    const p = s.positioning;
    if (p) {
      if (bad(p.grade)) tags.add(p.mine?.reachable && p.mine.stage === 'falling' && p.bestPreview?.stage !== 'falling' ? 'late-contact' : 'poor-meet');
      else if (p.grade === 'great') tags.add('good-meet');
    }
    if (s.recovery) {
      if (bad(s.recovery.grade)) tags.add('late-recovery');
      else if (s.recovery.grade === 'great') tags.add('good-recovery');
    }
    if (s.by === 'you' && s.best && s.grade) {
      const dtl = s.directionLabel.toLowerCase().includes('down the line');
      if (dtl && (s.footwork === 'stretched' || s.footwork === 'backpedaling') && bad(s.grade)) tags.add('stretched-dtl');
      if (s.status === 'denied' || s.grade === 'poor') tags.add('low-percentage');
      if (s.shot === 'approach' && s.target.y < 8.5 && bad(s.grade)) tags.add('rushed-net');
      if ((s.footwork === 'stretched' || s.footwork === 'backpedaling') && s.target.y < 7 && s.shot !== 'approach') tags.add('short-under-pressure');
      if (s.grade === 'great') tags.add('good-choice');
    }
  }
  // Serve +1: your first shot after serving was a poor choice.
  if (state.server === 'you' && state.start === 'serve') {
    const firstShot = state.shots.find((s) => s.by === 'you' && s.shot !== 'serve');
    if (firstShot?.grade && bad(firstShot.grade)) tags.add('missed-plus1');
  }
  if (r && r.winner === 'opp') {
    const last = state.shots[state.shots.length - 1];
    if (r.kind === 'unforced-error' && last?.by === 'you') tags.add('unforced-error');
    if (r.kind === 'double-fault') tags.add('double-fault');
  }
  return [...tags];
}

export function pointLog(state: RallyState, score: string, opponent: string): PointLog {
  return {
    kind: 'point',
    at: new Date().toISOString(),
    won: state.result?.winner === 'you',
    how: state.result?.reason ?? '',
    score,
    opponent,
    tags: tagPoint(state),
    footwork: state.shots.flatMap((s) => [s.positioning?.grade, s.recovery?.grade].filter((g): g is Grade => !!g)),
    shots: state.shots.filter((s) => s.by === 'you' && s.grade).map((s) => s.grade!),
  };
}

export interface TagCount {
  tag: TagId;
  count: number;
  /** Share of logged points with this tag (notes count as one point each). */
  share: number;
}

/** Tag frequencies over the most recent `window` entries. */
export function tagCounts(entries: LogEntry[], window = 40): TagCount[] {
  const recent = entries.slice(-window);
  const counts = new Map<TagId, number>();
  for (const e of recent) for (const t of new Set(e.tags)) counts.set(t, (counts.get(t) ?? 0) + (e.kind === 'note' ? 2 : 1));
  const n = Math.max(1, recent.length);
  return [...counts.entries()].map(([tag, count]) => ({ tag, count, share: count / n })).sort((a, b) => b.count - a.count);
}

/** The 2–3 cues to take onto court: your most frequent mistakes, footwork first when tied. */
export function focusCues(entries: LogEntry[]): { tag: TagId; cue: string; count: number }[] {
  const footworkFirst: TagId[] = ['late-recovery', 'poor-meet', 'late-contact'];
  return tagCounts(entries)
    .filter((t) => TAGS[t.tag].kind === 'mistake')
    .sort((a, b) => b.count - a.count || Number(footworkFirst.includes(b.tag)) - Number(footworkFirst.includes(a.tag)))
    .slice(0, 3)
    .map((t) => ({ tag: t.tag, cue: TAGS[t.tag].cue, count: t.count }));
}

const GRADE_POINTS: Record<Grade, number> = { great: 3, good: 2, ok: 1, poor: 0 };
export const gradeScore = (gs: Grade[]) => (gs.length ? Math.round((100 * gs.reduce((a, g) => a + GRADE_POINTS[g], 0)) / (3 * gs.length)) : null);

export function sessionStats(entries: LogEntry[]) {
  const points = entries.filter((e): e is PointLog => e.kind === 'point');
  return {
    points: points.length,
    won: points.filter((p) => p.won).length,
    footwork: gradeScore(points.flatMap((p) => p.footwork)),
    shots: gradeScore(points.flatMap((p) => p.shots)),
  };
}

export function toMarkdown(entries: LogEntry[]): string {
  const st = sessionStats(entries);
  const lines = [
    '# ShotClearance session log',
    '',
    `Points: ${st.points} (won ${st.won}) · Footwork score: ${st.footwork ?? '—'} · Shot choice score: ${st.shots ?? '—'}`,
    '',
    '## Focus cues for the next session',
    ...focusCues(entries).map((c, i) => `${i + 1}. ${c.cue} _(${TAGS[c.tag].label}, ×${c.count})_`),
    '',
    '## Log',
  ];
  for (const e of entries) {
    const when = e.at.replace('T', ' ').slice(0, 16);
    if (e.kind === 'note') lines.push(`- ${when} · **Note:** ${e.text}${e.tags.length ? ` [${e.tags.map((t) => TAGS[t].label).join(', ')}]` : ''}`);
    else lines.push(`- ${when} · ${e.won ? 'Won' : 'Lost'} (${e.score}, vs ${e.opponent}): ${e.how}${e.tags.length ? ` [${e.tags.map((t) => TAGS[t].label).join(', ')}]` : ''}`);
  }
  return lines.join('\n') + '\n';
}
