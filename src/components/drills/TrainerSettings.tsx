/** Trainer settings shared by the live and scenario modes: opponent persona and target-zone size. */
import { useState } from 'react';
import { ARCHETYPES, ARCHETYPE_ORDER, type Archetype } from '../../engine/rally/archetypes';
import { ZONE_GRIDS, ZONE_GRID_ORDER, type ZoneGridId } from '../../engine/drills/zones';
import { Section, Segmented } from '../ui';

const GRID_KEY = 'shot-clearance.zoneGrid';

function readGrid(): ZoneGridId {
  try {
    const v = localStorage.getItem(GRID_KEY);
    return v === 'big' || v === 'fine' ? v : 'medium';
  } catch {
    return 'medium';
  }
}

/** The placement zone size, remembered between visits. */
export function useZoneGrid(): [ZoneGridId, (g: ZoneGridId) => void] {
  const [grid, setGrid] = useState<ZoneGridId>(readGrid);
  // Medium (12) is the default.
  const set = (g: ZoneGridId) => {
    setGrid(g);
    try {
      localStorage.setItem(GRID_KEY, g);
    } catch {
      /* private mode: keep it for this visit */
    }
  };
  return [grid, set];
}

export function ZoneGridSection({ grid, onGrid }: { grid: ZoneGridId; onGrid: (g: ZoneGridId) => void }) {
  return (
    <Section title="Target zones">
      <Segmented value={grid} options={ZONE_GRID_ORDER.map((g) => ({ id: g, label: ZONE_GRIDS[g].label }))} onChange={onGrid} />
      <p className="mt-1.5 text-[11px] leading-snug text-slate-500">{ZONE_GRIDS[grid].blurb}</p>
    </Section>
  );
}

/** Opponent persona chips, with how they play and the plan to beat them. */
export function PersonaSection({ archetype, onArchetype, note }: { archetype: Archetype; onArchetype: (a: Archetype) => void; note?: string }) {
  const a = ARCHETYPES[archetype];
  return (
    <Section title="Opponent persona">
      <div role="radiogroup" aria-label="Opponent persona" className="grid grid-cols-2 gap-1.5">
        {ARCHETYPE_ORDER.map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={id === archetype}
            onClick={() => onArchetype(id)}
            className={`rounded-lg border px-2 py-2 text-left text-xs font-medium lg:py-1.5 ${
              id === archetype ? 'border-amber-300/70 bg-amber-300/10 text-white' : 'border-white/10 text-slate-300 hover:bg-white/5'
            }`}
          >
            {ARCHETYPES[id].short}
          </button>
        ))}
      </div>
      <p className="mt-2 text-[11px] leading-snug text-slate-400">
        <b className="text-slate-200">{a.label}:</b> {a.blurb}
      </p>
      <GamePlan archetype={archetype} className="mt-2" />
      {note && <p className="mt-1.5 text-[11px] leading-snug text-slate-500">{note}</p>}
    </Section>
  );
}

export function GamePlan({ archetype, className = '' }: { archetype: Archetype; className?: string }) {
  const a = ARCHETYPES[archetype];
  return (
    <p className={`rounded-lg border border-amber-300/25 bg-amber-300/[0.05] p-2 text-[11px] leading-snug text-slate-200 ${className}`}>
      <b className="text-amber-200">Game plan vs {a.short.toLowerCase()}:</b> {a.plan}
      {a.traits.note && <span className="text-slate-400"> This opponent {a.traits.note}.</span>}
    </p>
  );
}

/** Phones: compact pickers above the court. */
export function CompactPickers({
  archetype,
  onArchetype,
  grid,
  onGrid,
}: {
  archetype: Archetype;
  onArchetype: (a: Archetype) => void;
  grid?: ZoneGridId;
  onGrid?: (g: ZoneGridId) => void;
}) {
  const sel = 'min-w-0 flex-1 rounded-lg border border-white/15 bg-[var(--panel-bg,#0f1a17)] px-2 py-1.5 text-sm text-slate-100';
  return (
    <div className="flex items-center gap-2">
      <label className="flex min-w-0 flex-[1.4] items-center gap-1.5 text-[11px] text-slate-400">
        vs
        <select aria-label="Opponent persona" value={archetype} onChange={(e) => onArchetype(e.target.value as Archetype)} className={sel}>
          {ARCHETYPE_ORDER.map((id) => (
            <option key={id} value={id}>
              {ARCHETYPES[id].label}
            </option>
          ))}
        </select>
      </label>
      {grid && onGrid && (
        <select aria-label="Target zone size" value={grid} onChange={(e) => onGrid(e.target.value as ZoneGridId)} className={`${sel} flex-1`}>
          {ZONE_GRID_ORDER.map((g) => (
            <option key={g} value={g}>
              {ZONE_GRIDS[g].label} zones
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
