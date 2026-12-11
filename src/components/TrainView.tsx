/** Train: one tab for every trainer, picked with skill chips. Each skill stays mounted, so a rally in progress survives switching. */
import type { ProfiledRole, Profiles, TrainSkill } from '../appTypes';
import type { Archetype } from '../engine/rally/archetypes';
import type { PlayerProfile } from '../engine/shotModels';
import { DrillsView } from './drills/DrillsView';
import type { DisplaySettings } from './heatmapColors';

const SKILLS: { id: TrainSkill; label: string; blurb: string }[] = [
  { id: 'place', label: 'Position & Placement', blurb: 'Meet the ball, pick a target zone, recover' },
  { id: 'choice', label: 'Shot choice', blurb: 'Pick the right kind of shot for each ball' },
  { id: 'patterns', label: 'Patterns', blurb: 'Play 2–3 shot sequences, graded as a pattern' },
];

export function TrainView({
  skill,
  onSkill,
  ...rest
}: {
  skill: TrainSkill;
  onSkill: (s: TrainSkill) => void;
  profiles: Profiles;
  onProfile: (role: ProfiledRole, patch: Partial<PlayerProfile>) => void;
  display: DisplaySettings;
  archetype: Archetype;
  onArchetype: (a: Archetype) => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div role="tablist" aria-label="Skill" className="flex gap-1.5 overflow-x-auto px-3 pt-3 sm:px-4">
        {SKILLS.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={skill === s.id}
            title={s.blurb}
            onClick={() => onSkill(s.id)}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium ${
              skill === s.id ? 'border-lime-300 bg-lime-300 text-[var(--on-accent,#0b1411)]' : 'border-white/15 text-slate-300 hover:bg-white/10'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>
      <div className={skill === 'place' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
        <DrillsView trainer="placement" {...rest} />
      </div>
      <div className={skill === 'choice' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
        <DrillsView trainer="selection" {...rest} />
      </div>
      <div className={skill === 'patterns' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
        <DrillsView trainer="placement" patterns {...rest} />
      </div>
    </div>
  );
}
