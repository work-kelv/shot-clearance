import { useMemo, useState } from 'react';
import { DEFAULT_PLAYERS, type Detail, type Players, type ProfiledRole, type Profiles } from '../appTypes';
import type { CourtFormat, PlayerRole, Vec2 } from '../engine/courtGeometry';
import { HEATMAP_MODES, computeHeatmap, type HeatmapMode, type ScenarioInput } from '../engine/heatmapCalculator';
import { bestOption, evaluateOptions } from '../engine/recommend';
import {
  FOOTWORK_LABEL,
  INCOMING_ORDER,
  INCOMING_PRESETS,
  courtZone,
  legalShots,
  resolveShotModel,
  type Footwork,
  type IncomingPresetId,
  type PlayerProfile,
  type ShotTypeId,
  type Wing,
} from '../engine/shotModels';
import { CellInspector } from './CellInspector';
import { CourtView, scoreRange, type LensBest } from './CourtView';
import type { DisplaySettings } from './heatmapColors';
import { HeatmapLegend } from './HeatmapLegend';
import { ArchetypePicker } from './ArchetypePicker';
import { MatchupStrip } from './MatchupStrip';
import { ARCHETYPES, type Archetype } from '../engine/rally/archetypes';
import { RecommendationCard } from './RecommendationCard';
import { Section, Segmented } from './ui';

const LENS_LETTER: Record<HeatmapMode, string> = { 'high-percentage': 'S', 'expected-value': 'B', aggressive: 'A' };

function initialFormat(): CourtFormat {
  return new URLSearchParams(window.location.search).get('format') === 'doubles' ? 'doubles' : 'singles';
}

export function SandboxView({
  profiles,
  onProfile,
  display,
  detail,
  archetype,
  onArchetype,
}: {
  profiles: Profiles;
  onProfile: (role: ProfiledRole, patch: Partial<PlayerProfile>) => void;
  display: DisplaySettings;
  detail: Detail;
  archetype: Archetype;
  onArchetype: (a: Archetype) => void;
}) {
  const [format, setFormat] = useState<CourtFormat>(initialFormat);
  const [players, setPlayers] = useState<Players>(() => DEFAULT_PLAYERS[initialFormat()]);
  const [mode, setMode] = useState<HeatmapMode>('high-percentage');
  const [preset, setPreset] = useState<IncomingPresetId>('neutral');
  const [footwork, setFootwork] = useState<Footwork>('set');
  const [ballSide, setBallSide] = useState<Wing>('forehand');
  const [shotOverride, setShotOverride] = useState<ShotTypeId | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const base: Omit<ScenarioInput, 'shotType'> = useMemo(
    () => ({
      format,
      hitter: players.hitter,
      partner: players.partner,
      opponents: [players.opponent, players.opponent2],
      mode,
      hitterProfile: profiles.hitter,
      opponentProfiles: [profiles.opponent, profiles.opponent2],
      incoming: INCOMING_PRESETS[preset].ball,
      footwork,
      opponentTraits: ARCHETYPES[archetype].traits,
    }),
    [format, players, mode, profiles, preset, footwork, archetype],
  );
  const zone = courtZone(players.hitter.y);
  const legal = legalShots(players.hitter.y, ballSide);
  const options = useMemo(() => evaluateOptions(base, legal), [base, legal.join()]);
  const recommended = bestOption(options);
  const active = options.find((o) => o.shot === shotOverride) ?? recommended;
  const heatmap = active.heatmap;

  const lensBests: LensBest[] = useMemo(
    () =>
      HEATMAP_MODES.map((lens) => ({
        mode: lens.id,
        letter: LENS_LETTER[lens.id],
        label: lens.label,
        result: lens.id === mode ? heatmap.best : computeHeatmap({ ...base, mode: lens.id, shotType: active.shot }).best,
      })),
    [base, active.shot, heatmap, mode],
  );

  const pinned = selectedId ? heatmap.byId.get(selectedId) : undefined;
  const result = pinned ?? heatmap.best;

  const modelFor = (s: ShotTypeId) => resolveShotModel(s, profiles.hitter);
  const activeLabel = `${profiles.hitter.hand === 'left' ? 'Left-handed ' : ''}${modelFor(active.shot).label}`;
  const others = options.filter((o) => o.shot !== active.shot);
  const shotReason =
    options.length === 1
      ? zone === 'net'
        ? 'At the net: volley it before it bounces.'
        : 'The only stroke for a ball on this side.'
      : active === recommended
        ? `Recommended: best target ${active.heatmap.best.score} vs ${others
            .map((o) => `${modelFor(o.shot).shortLabel} ${o.heatmap.best.score}`)
            .join(', ')}.`
        : `Your choice. ${modelFor(recommended.shot).label} would score ${recommended.heatmap.best.score}.`;

  const movePlayer = (role: PlayerRole, p: Vec2) => setPlayers((ps) => ({ ...ps, [role]: p }));
  const changeFormat = (f: CourtFormat) => {
    if (f === format) return;
    setFormat(f);
    setPlayers(DEFAULT_PLAYERS[f]);
    setSelectedId(null);
  };
  const reset = () => {
    setPlayers(DEFAULT_PLAYERS[format]);
    setSelectedId(null);
    setPreset('neutral');
    setFootwork('set');
    setShotOverride(null);
  };
  const deepest = format === 'doubles' ? (players.opponent.y >= players.opponent2.y ? 'Opp 1' : 'Opp 2') : null;

  return (
    <main className="grid min-h-0 flex-1 grid-cols-1 gap-4 p-3 sm:p-4 lg:grid-cols-[300px_minmax(0,1fr)_350px]">
      {/* Left: the situation */}
      <aside className="order-3 min-w-0 min-h-0 overflow-y-auto rounded-xl border border-white/10 bg-white/[0.03] p-4 lg:order-none">
        <div className="flex flex-col gap-5">
          <Section title="Matchup">
            <MatchupStrip
              roles={format === 'singles' ? ['hitter', 'opponent'] : ['hitter', 'opponent', 'opponent2']}
              labels={format === 'singles' ? undefined : { opponent: 'Opp 1', opponent2: 'Opp 2' }}
              profiles={profiles}
              onProfile={onProfile}
              chipSuffix={archetype === 'all-court' ? undefined : { opponent: ARCHETYPES[archetype].label, opponent2: ARCHETYPES[archetype].label }}
              extra={{
                opponent: <ArchetypePicker value={archetype} onChange={onArchetype} />,
                opponent2: <ArchetypePicker value={archetype} onChange={onArchetype} />,
              }}
            />
            {archetype !== 'all-court' && (
              <p className="mt-1.5 text-[11px] text-slate-500">
                <b className="text-slate-300">{ARCHETYPES[archetype].label}:</b> {ARCHETYPES[archetype].traits.note}; moves at {Math.round(ARCHETYPES[archetype].traits.speedFactor * 100)}% of normal speed.
              </p>
            )}
          </Section>

          <Section title="Situation">
            <div className="flex flex-col gap-2.5">
              <Segmented
                label="Format"
                value={format}
                options={[
                  { id: 'singles', label: 'Singles' },
                  { id: 'doubles', label: 'Doubles' },
                ]}
                onChange={changeFormat}
              />
              <div>
                <div className="mb-1 text-[11px] text-slate-400">Ball coming to you</div>
                <div role="radiogroup" aria-label="Ball coming to you" className="flex flex-col gap-1">
                  {INCOMING_ORDER.map((id) => (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={preset === id}
                      onClick={() => {
                        setPreset(id);
                        setFootwork(INCOMING_PRESETS[id].footwork);
                      }}
                      className={`flex items-center justify-between rounded-md border px-2.5 py-1.5 text-left text-xs ${
                        preset === id ? 'border-lime-300/60 bg-lime-300/10 text-white' : 'border-white/10 text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      <span>{INCOMING_PRESETS[id].label}</span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {INCOMING_PRESETS[id].ball.speedKmh} km/h · {INCOMING_PRESETS[id].ball.heightM.toFixed(1)} m
                      </span>
                    </button>
                  ))}
                </div>
              </div>
              <Segmented
                label="Your footwork"
                value={footwork}
                options={(Object.keys(FOOTWORK_LABEL) as Footwork[]).map((f) => ({
                  id: f,
                  label: { set: 'Set', 'moving-forward': 'Fwd', stretched: 'Wide', backpedaling: 'Back', jammed: 'Jammed' }[f],
                  title: FOOTWORK_LABEL[f],
                }))}
                onChange={setFootwork}
              />
              {zone !== 'net' && (
                <Segmented
                  label="Ball is on your"
                  value={ballSide}
                  options={[
                    { id: 'forehand', label: 'Forehand side' },
                    { id: 'backhand', label: 'Backhand side' },
                  ]}
                  onChange={(w) => {
                    setBallSide(w);
                    setShotOverride(null);
                  }}
                />
              )}
            </div>
          </Section>

          <Section title="Shot">
            <div role="radiogroup" aria-label="Shot" className="flex flex-col gap-1.5">
              {options.map((o) => {
                const isActive = o.shot === active.shot;
                return (
                  <button
                    key={o.shot}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    onClick={() => setShotOverride(o === recommended ? null : o.shot)}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                      isActive ? 'border-lime-300/70 bg-lime-300/10 text-white' : 'border-white/10 bg-white/[0.02] text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <span className="text-sm font-medium">{modelFor(o.shot).label}</span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      {o === recommended && <span className="rounded bg-lime-300/20 px-1.5 text-[10px] font-semibold text-lime-200">BEST</span>}
                      <span className="font-mono text-xs text-slate-400">{o.heatmap.best.score}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11px] leading-snug text-slate-500">
              Shots are picked from where you stand and which side the ball is on. Drag YOU inside the baseline for
              approach shots, or to the net for volleys.
            </p>
          </Section>

          <Section title="Lens">
            <Segmented
              size="md"
              value={mode}
              options={HEATMAP_MODES.map((m) => ({ id: m.id, label: m.label }))}
              onChange={(m) => {
                setMode(m);
                setSelectedId(null);
              }}
            />
            <p className="mt-1.5 text-xs leading-snug text-slate-400">{HEATMAP_MODES.find((m) => m.id === mode)?.blurb}</p>
          </Section>

          <details className="group">
            <summary className="cursor-pointer list-none text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400 hover:text-slate-200">
              <span className="mr-1 inline-block transition-transform group-open:rotate-90">▸</span>Colour legend
            </summary>
            <div className="mt-2">
              <HeatmapLegend mode={mode} display={display} scoreRange={scoreRange(heatmap)} />
            </div>
          </details>

          <button type="button" onClick={reset} className="self-start rounded-md border border-white/15 px-3 py-2 text-xs text-slate-300 hover:bg-white/10 lg:px-2.5 lg:py-1">
            Reset situation
          </button>
        </div>
      </aside>

      {/* Centre: court */}
      <section className="order-1 flex min-w-0 flex-col items-center justify-center gap-2 lg:order-none lg:min-h-0" aria-label="Court">
        <div className="flex min-h-0 w-full flex-1 items-center justify-center">
          <CourtView
            heatmap={heatmap}
            format={format}
            players={players}
            activeCell={result}
            selectedId={selectedId}
            display={display}
            lensBests={lensBests}
            mode={mode}
            onMovePlayer={movePlayer}
            onSelectCell={setSelectedId}
          />
        </div>
        <p className="hidden text-center text-[11px] text-slate-500 lg:block">
          Drag players · Click a target to pin it (Esc clears) · Shift+click moves the nearest opponent · Click your half to move yourself
        </p>
        <p className="text-center text-[11px] text-slate-500 lg:hidden">Drag a player to move them · Tap their half to pin a target · Tap your half to move yourself</p>
      </section>

      {/* Right: recommendation / analysis */}
      <aside className="order-2 min-w-0 min-h-0 overflow-y-auto rounded-xl border border-white/10 bg-white/[0.03] p-4 lg:order-none">
        {detail === 'coach' ? (
          <RecommendationCard
            result={result}
            pinned={!!pinned}
            best={heatmap.best}
            mode={mode}
            shotLabel={activeLabel}
            shotReason={shotReason}
            lensBests={lensBests}
            answering={deepest ? `You're answering ${deepest}'s ball (the deeper opponent).` : undefined}
            onPin={setSelectedId}
          />
        ) : (
          <CellInspector result={result} source={pinned ? 'pinned' : 'best'} mode={mode} shotType={active.shot} profiles={profiles} format={format} />
        )}
      </aside>
    </main>
  );
}
