import { ARCHETYPES, ARCHETYPE_ORDER, type Archetype } from '../engine/rally/archetypes';

/** Opponent playing style: how they choose shots, move and what they dislike receiving. */
export function ArchetypePicker({ value, onChange }: { value: Archetype; onChange: (a: Archetype) => void }) {
  return (
    <div className="mt-3 border-t border-white/10 pt-2.5">
      <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Playing style</div>
      <div role="radiogroup" aria-label="Opponent playing style" className="flex flex-col gap-1">
        {ARCHETYPE_ORDER.map((a) => (
          <button
            key={a}
            type="button"
            role="radio"
            aria-checked={a === value}
            onClick={() => onChange(a)}
            className={`rounded-md border px-2 py-1 text-left text-xs ${
              a === value ? 'border-amber-300/60 bg-amber-300/10 text-white' : 'border-white/10 text-slate-300 hover:bg-white/5'
            }`}
          >
            <div className="font-semibold">{ARCHETYPES[a].label}</div>
            <div className="text-[10.5px] leading-snug text-slate-400">{ARCHETYPES[a].blurb}</div>
          </button>
        ))}
      </div>
    </div>
  );
}
