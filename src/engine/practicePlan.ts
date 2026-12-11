/**
 * From screen to court: turn your logged habits and weakest trainer areas into an on-court practice
 * plan (cones, feeds, reps and one cue per drill). Pure; the UI shows it and exports it as Markdown.
 */
import type { CategoryStats, TrainerId } from './drills/tracker';
import type { DrillCategory } from './drills/scenarios';
import { focusCues, type LogEntry, type TagId } from './rally/sessionLog';

export interface CourtDrill {
  id: string;
  name: string;
  /** Why it's in your plan (from your data). */
  why: string;
  /** Cones, feeder and where you start. */
  setup: string;
  reps: string;
  cue: string;
  minutes: number;
}

type DrillSpec = Omit<CourtDrill, 'why'>;

/** One drill per habit you can fix on court. */
const HABIT_DRILLS: Partial<Record<TagId, DrillSpec>> = {
  'late-recovery': {
    id: 'recover-bisector',
    name: 'Hit and recover to the bisector',
    setup: 'Cone 1 m behind the centre mark and one 1.5 m to each side of it. Feeder alternates corners.',
    reps: '4 sets × 8 balls; after each shot touch the cone that splits their angles before the next feed',
    cue: 'Split-step on the bisector as the feeder hits, not on the centre mark.',
    minutes: 10,
  },
  'poor-meet': {
    id: 'meet-arm-length',
    name: 'First step and spacing',
    setup: 'Feeder at the service line, mixing heights and depths. Rope or racquet laid an arm’s length from your landing foot.',
    reps: '3 sets × 10 balls; call "bounce" out loud, then move',
    cue: 'Move on the bounce call; meet the ball an arm’s length away at waist height.',
    minutes: 8,
  },
  'late-contact': {
    id: 'take-on-rise',
    name: 'Take it on the rise',
    setup: 'Two cones 1 m inside the baseline. Feeder sends deep high balls.',
    reps: '3 sets × 10 balls; you may not hit from behind the cones',
    cue: 'Step in and catch the ball at the top of the bounce.',
    minutes: 8,
  },
  'stretched-dtl': {
    id: 'stretched-crosscourt',
    name: 'Stretched? Go crosscourt high',
    setup: 'Target: 2 × 2 m box in the deep crosscourt corner. Feeder pulls you wide.',
    reps: '3 sets × 8 balls each wing; count balls landing in the box',
    cue: 'Wide and late = high and crosscourt, every time.',
    minutes: 10,
  },
  'low-percentage': {
    id: 'one-metre-inside',
    name: 'One metre inside the lines',
    setup: 'Rope or cones 1 m inside both sidelines and the baseline. Rally crosscourt with a partner.',
    reps: 'First to 15 balls in a row inside the inner court',
    cue: 'Your target is the inner court; the lines are for the opponent.',
    minutes: 10,
  },
  'unforced-error': {
    id: 'net-clearance',
    name: 'Net clearance rally',
    setup: 'String a rope or a band 1 m above the net tape. Rally from the baseline.',
    reps: '3 rallies to 20 balls; every ball must clear the rope',
    cue: 'A metre over the tape and let topspin bring it down.',
    minutes: 10,
  },
  'double-fault': {
    id: 'kick-second',
    name: 'Second-serve ladder',
    setup: 'Cone target at the body and the backhand corner, 0.6 m inside the lines, each box.',
    reps: '5 × 10 second serves; restart the set after two misses in a row',
    cue: 'Brush up the back of the ball: kick to the body or backhand with margin.',
    minutes: 10,
  },
  'rushed-net': {
    id: 'approach-short-only',
    name: 'Approach off the short ball only',
    setup: 'Feeder mixes deep and short balls. Cone in the deep backhand corner as the approach target.',
    reps: '3 sets × 10; approach only when the ball lands inside the service line',
    cue: 'Short ball in, deep approach to the backhand, then close.',
    minutes: 10,
  },
  'short-under-pressure': {
    id: 'defend-height',
    name: 'Defend with height and depth',
    setup: 'Feeder sends hard balls corner to corner. Target band: the last 2.7 m of the court.',
    reps: '3 sets × 8 balls; only balls landing deep count',
    cue: 'Under pressure, aim high and deep to buy time.',
    minutes: 8,
  },
  'missed-plus1': {
    id: 'serve-plus-one',
    name: 'Serve +1 pattern',
    setup: 'Serve wide; feeder immediately sends a mid-court ball to your forehand.',
    reps: '10 per court; hit the +1 into the open court (cone in the far corner)',
    cue: 'Decide the +1 before you serve.',
    minutes: 10,
  },
};

/** One drill per trainer area when your accuracy there is low. */
const AREA_DRILLS: Record<TrainerId, Record<DrillCategory, DrillSpec>> = {
  positioning: {
    returns: {
      id: 'return-position',
      name: 'Return position drill',
      setup: 'Partner serves first and second serves. Mark your return spot with a cone; move it after each miss-hit.',
      reps: '3 × 10 returns per court',
      cue: 'Start on the bisector of their serve angles, split as they hit.',
      minutes: 10,
    },
    defense: {
      id: 'defend-corners',
      name: 'Corner to corner footwork',
      setup: 'Feeder at the net hits to alternate deep corners.',
      reps: '4 × 6 balls; full recovery each time',
      cue: 'Crossover step out, shuffle back, split before every feed.',
      minutes: 8,
    },
    neutral: {
      id: 'neutral-spacing',
      name: 'Neutral rally spacing',
      setup: 'Crosscourt rally from the baseline with a partner.',
      reps: '3 rallies to 15 balls',
      cue: 'Small adjusting steps: be set before the bounce.',
      minutes: 8,
    },
  },
  placement: {
    returns: {
      id: 'return-targets',
      name: 'Return to targets',
      setup: 'Two cones: deep middle and deep crosscourt.',
      reps: '3 × 10 returns; score 1 per cone zone hit',
      cue: 'Return deep through the middle unless the serve is weak.',
      minutes: 8,
    },
    defense: {
      id: 'defend-to-middle',
      name: 'Defend to the deep middle',
      setup: 'Target box 3 m wide in the deep middle. Feeder moves you wide.',
      reps: '3 × 8 balls',
      cue: 'When you are pulled wide, the deep middle is always open.',
      minutes: 8,
    },
    neutral: {
      id: 'seven-spots',
      name: 'Spot calling',
      setup: 'Cones on spots 4 (deep crosscourt), 3 (deep middle) and 5 (angle). Feeder calls a spot as you set up.',
      reps: '4 × 8 balls',
      cue: 'Pick the spot that fits where you are standing.',
      minutes: 10,
    },
  },
  selection: {
    returns: {
      id: 'block-or-drive',
      name: 'Block or drive the return',
      setup: 'Partner mixes big first serves and weaker second serves.',
      reps: '3 × 10; block the big ones deep, drive the weak ones',
      cue: 'Big serve: short swing. Weak serve: step in.',
      minutes: 8,
    },
    defense: {
      id: 'slice-or-loop',
      name: 'Slice or loop when stretched',
      setup: 'Feeder pulls you wide with pace.',
      reps: '3 × 8; slice low or loop high, never flat',
      cue: 'Stretched: change the height, not the pace.',
      minutes: 8,
    },
    neutral: {
      id: 'attack-short',
      name: 'Attack the short ball',
      setup: 'Feeder mixes deep and short balls.',
      reps: '3 × 10; drive or approach every short ball, rally the deep ones',
      cue: 'Short and high = attack. Deep = rally.',
      minutes: 8,
    },
  },
};

const WARM_UP: CourtDrill = {
  id: 'warm-up',
  name: 'Mini tennis and dynamic warm-up',
  why: 'Every session.',
  setup: 'Service boxes only, then back to the baseline.',
  reps: '5 minutes mini tennis, 5 minutes baseline rally',
  cue: 'Split on every ball.',
  minutes: 10,
};

const PLAY_POINTS: CourtDrill = {
  id: 'play-points',
  name: 'Play points with one focus',
  why: 'Take the drills into match play.',
  setup: 'Normal points; pick one cue from above before each game.',
  reps: 'One set or 20 minutes',
  cue: 'One cue per game, said out loud before you serve or return.',
  minutes: 20,
};

const CATEGORY_WORD: Record<DrillCategory, string> = { returns: 'returns', defense: 'baseline defence', neutral: 'neutral and attacking balls' };
const TRAINER_WORD: Record<TrainerId, string> = { positioning: 'Positioning', placement: 'Placement', selection: 'Shot choice' };

export interface PracticePlan {
  drills: CourtDrill[];
  minutes: number;
  /** True when there wasn't enough data and the plan is the general one. */
  generic: boolean;
}

/**
 * Up to 4 focused drills: your most frequent habits first, then trainer areas under 60% accuracy
 * (with at least 5 attempts), framed by a warm-up and points.
 */
export function practicePlan(log: LogEntry[], areas: Partial<Record<TrainerId, CategoryStats[]>>, max = 4): PracticePlan {
  const picked: CourtDrill[] = [];
  const seen = new Set<string>();
  const add = (d: DrillSpec | undefined, why: string) => {
    if (!d || seen.has(d.id) || picked.length >= max) return;
    seen.add(d.id);
    picked.push({ ...d, why });
  };
  for (const c of focusCues(log)) add(HABIT_DRILLS[c.tag], `Your log: this habit came up ${c.count} time${c.count === 1 ? '' : 's'} recently.`);
  const weak = (Object.entries(areas) as [TrainerId, CategoryStats[]][])
    .flatMap(([t, stats]) => stats.filter((s) => s.attempts >= 5 && s.accuracy !== null && s.accuracy < 0.6).map((s) => ({ t, s })))
    .sort((a, b) => a.s.accuracy! - b.s.accuracy!);
  for (const { t, s } of weak) add(AREA_DRILLS[t][s.category], `${TRAINER_WORD[t]} trainer: ${Math.round(s.accuracy! * 100)}% on ${CATEGORY_WORD[s.category]}.`);
  const generic = picked.length === 0;
  if (generic) {
    add(HABIT_DRILLS['late-recovery'], 'A good default: recovery wins club points.');
    add(AREA_DRILLS.placement.neutral, 'A good default: choose spots by position.');
  }
  const drills = [WARM_UP, ...picked, PLAY_POINTS];
  return { drills, minutes: drills.reduce((a, d) => a + d.minutes, 0), generic };
}

export function planToMarkdown(plan: PracticePlan, date = new Date()): string {
  const lines = [`# Practice plan · ${date.toISOString().slice(0, 10)}`, '', `About ${plan.minutes} minutes.${plan.generic ? ' (General plan: play more points or drills to personalise it.)' : ''}`, ''];
  plan.drills.forEach((d, i) => {
    lines.push(`## ${i + 1}. ${d.name} (${d.minutes} min)`, `- Why: ${d.why}`, `- Setup: ${d.setup}`, `- Reps: ${d.reps}`, `- Cue: ${d.cue}`, '');
  });
  return lines.join('\n');
}
