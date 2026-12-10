import { useMemo, useState, type ReactNode } from 'react';
import type { ProfiledRole, Profiles } from '../../appTypes';
import type { Vec2 } from '../../engine/courtGeometry';
import { HEATMAP_MODES, type CellResult, type HeatmapMode } from '../../engine/heatmapCalculator';
import { ARCHETYPES, type Archetype } from '../../engine/rally/archetypes';
import { STANCE_LABEL, STANCE_STAGE, hintPosition, previewPosition, stancePositions, type PathStage, type PositionGrade, type PositionPreview } from '../../engine/rally/ballPath';
import { turningPoint } from '../../engine/rally/coach';
import { awardPoint, newMatch, pointLabel, pressureLabel, serverFor, sideFor, type MatchScore } from '../../engine/rally/scoring';
import { SERVE_TYPE_LABEL, YOUR_SERVE, classifyServe, yourServeInProb, type YourServeStyle } from '../../engine/rally/serve';
import { nearWing } from '../../engine/shotModels';
import { rotate } from '../../engine/perspective';
import {
  DIFFICULTY,
  confirmPosition,
  confirmRecovery,
  newPoint,
  playYourShot,
  reviewShot,
  serveYours,
  startPoint,
  yourOptions,
  type Difficulty,
  type EndKind,
  GRADING_LENS,
  type Grade,
  type PlayShot,
  type RallyState,
  type ShotReview,
  type StartKind,
} from '../../engine/rally/rally';
import { bestOption } from '../../engine/recommend';
import { FOOTWORK_LABEL, autoShot, resolveShotModel, type PlayerProfile, type ShotTypeId } from '../../engine/shotModels';
import { spotPhrase, targetPhrase } from '../describe';
import type { DisplaySettings } from '../heatmapColors';
import { ArchetypePicker } from '../ArchetypePicker';
import { MatchupStrip } from '../MatchupStrip';
import { sessionLog, useSessionLog } from '../sessionStore';
import { focusCues, pointLog } from '../../engine/rally/sessionLog';
import { StatusBadge } from '../StatusBadge';
import { Section, Segmented, Toggle, pct0 } from '../ui';
import { LENS_LETTER, PlayCourt, STAGE_COLOUR } from './PlayCourt';

const GRADE_STYLE: Record<Grade, { label: string; cls: string }> = {
  great: { label: 'Great choice', cls: 'bg-emerald-500 text-white' },
  good: { label: 'Good', cls: 'bg-lime-300 text-[var(--on-accent,#0b1411)]' },
  ok: { label: 'OK', cls: 'bg-amber-400 text-[#0b1411]' },
  poor: { label: 'Poor choice', cls: 'bg-rose-500 text-white' },
};

const END_LABEL: Record<EndKind, string> = {
  ace: 'Ace',
  winner: 'Winner',
  'forced-error': 'Forced error',
  'unforced-error': 'Unforced error',
  'double-fault': 'Double fault',
  unreachable: 'Out of reach',
  limit: 'Rally limit',
};

const newSeed = () => (Math.random() * 2 ** 31) >>> 0;

/** How easily the opponent gets to this ball, from the share of their speed it needs. */
function reachWord(ratio: number): string {
  if (ratio < 0.6) return 'easy';
  if (ratio < 0.9) return 'stretched';
  if (ratio <= 1.15) return 'barely';
  return 'out of reach';
}

export function PlayView({
  profiles,
  onProfile,
  display,
  archetype,
  onArchetype: setArchetype,
}: {
  profiles: Profiles;
  onProfile: (role: ProfiledRole, patch: Partial<PlayerProfile>) => void;
  display: DisplaySettings;
  archetype: Archetype;
  onArchetype: (a: Archetype) => void;
}) {
  const [difficulty, setDifficulty] = useState<Difficulty>('club');
  const [startKind, setStartKind] = useState<StartKind>('serve');
  const [coachHints, setCoachHints] = useState(false);
  const [hintLens, setHintLens] = useState<HeatmapMode>('expected-value');
  const [bestOf, setBestOf] = useState<1 | 3>(1);
  const [match, setMatch] = useState<MatchScore>(() => newMatch(1, 'you'));
  const [serveStyle, setServeStyle] = useState<YourServeStyle>('flat');
  const [aim, setAim] = useState<Vec2 | null>(null);
  const [pointStart, setPointStart] = useState<RallyState>(() =>
    newPoint({ seed: newSeed(), difficulty: 'club', youProfile: profiles.hitter, oppProfile: profiles.opponent, server: 'you', side: 'deuce' }),
  );
  const [rally, setRally] = useState<RallyState>(pointStart);
  const [replaying, setReplaying] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [showRecHint, setShowRecHint] = useState(false);
  const [showPosHint, setShowPosHint] = useState(false);
  const [showReview, setShowReview] = useState(true);
  const [shot, setShot] = useState<ShotTypeId | null>(null);
  const [cellId, setCellId] = useState<string | null>(null);
  const [recoveryPos, setRecoveryPos] = useState<Vec2>(() => pointStart.you);
  const [tally, setTally] = useState({ won: 0, lost: 0 });
  const [focus, setFocus] = useState<'full' | 'footwork'>('full');
  const [foot, setFoot] = useState<{ meet: Grade[]; recover: Grade[] }>({ meet: [], recover: [] });

  // ── Decide: your options, the auto-inferred shot, the hint.
  const options = useMemo(() => (rally.phase === 'decide' ? yourOptions(rally, hintLens) : []), [rally, hintLens]);
  const recommended = options.length ? bestOption(options) : null;
  const auto: ShotTypeId | null = rally.ball
    ? autoShot({
        hitterY: rally.ball.contact.y,
        wing: rally.ball.wing,
        volleying: rally.ball.volleying,
        heightM: rally.ball.incoming.heightM,
        footwork: rally.ball.footwork,
      })
    : null;
  const autoOpt = options.find((o) => o.shot === auto) ?? options[0] ?? null;
  const activeOpt = options.find((o) => o.shot === shot) ?? autoOpt;
  const hintVisible = rally.phase === 'decide' && (coachHints || showHint);
  const selected = activeOpt && cellId ? (activeOpt.heatmap.byId.get(cellId) ?? null) : null;

  // ── Position: what happens where you stand, a suggested spot, quick stances.
  const inc = rally.phase === 'position' ? rally.incoming : null;
  const preview = useMemo(
    () => (inc ? previewPosition(inc.path, rally.you, recoveryPos, rally.youProfile, inc.serve) : null),
    [inc, rally.you, recoveryPos, rally.youProfile],
  );
  const posHint = useMemo(() => (inc ? hintPosition(inc.path, rally.you, rally.youProfile, inc.serve) : null), [inc, rally.you, rally.youProfile]);
  const stances = useMemo(() => (inc ? stancePositions(inc.path, rally.you, rally.youProfile, inc.serve) : []), [inc, rally.you, rally.youProfile]);

  // ── After you commit: reveal the heatmap and the best target per lens.
  const lastShot = rally.shots[rally.shots.length - 1];
  const review = useMemo(
    () => ((rally.phase === 'recover' || rally.phase === 'over') && lastShot?.by === 'you' ? reviewShot(rally, lastShot) : null),
    [rally, lastShot],
  );
  const courtHeatmap = hintVisible && activeOpt ? activeOpt.heatmap : review && showReview ? review.heatmap : null;

  const apply = (incoming: RallyState) => {
    let next = incoming;
    // Footwork focus: the engine plays your shot (natural shot, best target) so you only position and recover.
    if (focus === 'footwork' && next.phase === 'decide' && next.ball) {
      const opts = yourOptions(next, GRADING_LENS);
      const nat = autoShot({
        hitterY: next.ball.contact.y,
        wing: next.ball.wing,
        volleying: next.ball.volleying,
        heightM: next.ball.incoming.heightM,
        footwork: next.ball.footwork,
      });
      const o = opts.find((x) => x.shot === nat) ?? bestOption(opts);
      next = playYourShot(next, o.shot, o.heatmap.best.cell.id);
    }
    // Footwork grades from this step.
    if (!replaying) {
      const i = rally.shots.length - 1;
      const met = rally.phase === 'position' ? next.shots[i]?.positioning?.grade : undefined;
      const rec = rally.phase === 'recover' ? next.shots[i]?.recovery?.grade : undefined;
      if (met || rec) setFoot((f) => ({ meet: met ? [...f.meet, met] : f.meet, recover: rec ? [...f.recover, rec] : f.recover }));
    }
    if (next.phase === 'over' && rally.phase !== 'over' && next.result && !replaying) {
      const w = next.result.winner;
      setTally((t) => (w === 'you' ? { ...t, won: t.won + 1 } : { ...t, lost: t.lost + 1 }));
      setMatch((m) => awardPoint(m, w));
      // The score before this point, as players call it.
      sessionLog.append(pointLog(next, `${match.games[0]}–${match.games[1]}, ${pointLabel(match)}`, ARCHETYPES[next.archetype].label));
    }
    if (next.phase === 'serve' && next.secondServe && !rally.secondServe) setServeStyle('kick');
    setRally(next);
    setShowHint(false);
    setShot(null);
    setCellId(null);
    if (next.phase === 'position') {
      setRecoveryPos(next.you);
      setShowPosHint(coachHints);
    }
    if (next.phase === 'recover' && next.recover) {
      setRecoveryPos(next.recover.from);
      setShowRecHint(coachHints);
    }
  };

  // A replay keeps the original point's settings; otherwise the current setup applies.
  const start = () =>
    apply(
      startPoint(
        replaying
          ? { ...rally, you: recoveryPos }
          : { ...rally, you: recoveryPos, youProfile: profiles.hitter, oppProfile: profiles.opponent, difficulty, archetype, start: startKind },
      ),
    );
  const hit = () => activeOpt && cellId && apply(playYourShot(rally, activeOpt.shot, cellId));
  const serve = () => {
    if (!aim) return;
    const fresh = !replaying && rally.shots.length === 0;
    apply(serveYours(fresh ? { ...rally, youProfile: profiles.hitter, oppProfile: profiles.opponent, difficulty, archetype } : rally, aim, serveStyle));
  };
  const ready = () => apply(confirmRecovery(rally, recoveryPos));
  const setPosition = () => apply(confirmPosition(rally, recoveryPos));
  const resetTo = (p: RallyState) => {
    setRally(p);
    setAim(null);
    setServeStyle('flat');
    setRecoveryPos(p.you);
    setShowHint(false);
    setShot(null);
    setCellId(null);
  };
  const pointFor = (m: MatchScore) =>
    newPoint({
      seed: newSeed(),
      difficulty,
      youProfile: profiles.hitter,
      oppProfile: profiles.opponent,
      server: serverFor(m),
      side: sideFor(m),
      archetype,
      start: startKind,
    });
  const nextPoint = () => {
    const p = pointFor(match);
    setPointStart(p);
    setReplaying(false);
    resetTo(p);
  };
  const startMatch = () => {
    const m = newMatch(bestOf, 'you');
    setMatch(m);
    setTally({ won: 0, lost: 0 });
    const p = pointFor(m);
    setPointStart(p);
    setReplaying(false);
    resetTo(p);
  };
  /** Same seed, same start: the same serve or feed comes, so you can try a better choice. */
  const replay = () => {
    setReplaying(true);
    resetTo(pointStart);
  };

  const logEntries = useSessionLog();
  const topCue = focusCues(logEntries)[0];
  const youShots = rally.shots.filter((s) => s.by === 'you' && s.shot !== 'serve');
  // Latest footwork decisions this point, for feedback and the on-court reveal.
  const lastMeet = [...rally.shots].reverse().find((s) => s.positioning)?.positioning ?? null;
  const lastRecShot = [...rally.shots].reverse().find((s) => s.recovery);
  const lastRec = lastRecShot?.recovery ?? null;
  const posReveal = lastMeet && (rally.phase === 'decide' || rally.phase === 'recover' || rally.phase === 'over') ? lastMeet : null;
  const recReveal = lastRec && (rally.phase === 'position' || rally.phase === 'over') ? { ...lastRec, from: rally.opp } : null;
  const servingPoint = rally.server === 'you' && rally.start === 'serve';
  const aimIn = aim && rally.phase === 'serve' ? yourServeInProb(aim, rally.side, serveStyle) : null;
  const aimType = aim ? classifyServe(aim) : null;
  const aimInfo = aim && aimIn !== null ? `${SERVE_TYPE_LABEL[aimType!]} · ${Math.round(aimIn * 100)}% in` : null;
  // Which side of their box is their backhand (from their return position).
  const theirBackhandWide =
    rally.phase === 'serve' && nearWing(rally.oppProfile, rotate(rally.opp), { x: rotate(rally.opp).x + Math.sign(rotate(rally.opp).x) * 1.2, y: rotate(rally.opp).y }) === 'backhand';
  const lastYour = youShots[youShots.length - 1];
  const lastOpp = [...rally.shots].reverse().find((s) => s.by === 'opp');

  return (
    <main className="grid min-h-0 flex-1 grid-cols-1 gap-4 p-3 sm:p-4 lg:grid-cols-[280px_minmax(0,1fr)_370px]">
      {/* Left: setup */}
      <aside className="order-3 min-w-0 min-h-0 overflow-y-auto rounded-xl border border-white/10 bg-white/[0.03] p-4 lg:order-none">
        <div className="flex flex-col gap-5">
          <Section title="Training focus">
            <Segmented
              value={focus}
              options={[
                { id: 'footwork', label: 'Footwork only' },
                { id: 'full', label: 'Full rally' },
              ]}
              onChange={setFocus}
            />
            <p className="mt-1.5 text-[11px] text-slate-500">
              {focus === 'footwork'
                ? 'The engine hits your shots for you. You only choose where to meet each ball and where to recover: the part that wins club points.'
                : 'You position, pick the shot and target, and recover.'}
            </p>
            <FootworkScore meet={foot.meet} recover={foot.recover} />
            {topCue && (
              <p className="mt-2 rounded-lg border border-lime-300/25 bg-lime-300/[0.05] p-2 text-[11px] leading-snug text-slate-200">
                <b className="text-lime-200">Focus cue:</b> {topCue.cue} <span className="text-slate-500">(Session Log)</span>
              </p>
            )}
          </Section>
          <Section title="Match">
            <Segmented
              value={String(bestOf) as '1' | '3'}
              options={[
                { id: '1', label: 'One set' },
                { id: '3', label: 'Best of 3' },
              ]}
              onChange={(v) => setBestOf(v === '3' ? 3 : 1)}
            />
            <button type="button" onClick={startMatch} className="mt-2 w-full rounded-lg border border-white/20 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10">
              New match (you serve first)
            </button>
            <p className="mt-1.5 text-[11px] text-slate-500">
              Points won {tally.won} – {tally.lost}. {replaying ? 'Replaying a point: it does not count.' : 'Tiebreak at 6–6.'}
            </p>
          </Section>
          <Section title="Matchup">
            <MatchupStrip
              roles={['hitter', 'opponent']}
              profiles={profiles}
              onProfile={onProfile}
              chipSuffix={{ opponent: ARCHETYPES[archetype].label }}
              extra={{ opponent: <ArchetypePicker value={archetype} onChange={setArchetype} /> }}
            />
            <p className="mt-1.5 text-[11px] text-slate-500">
              <b className="text-slate-300">{ARCHETYPES[archetype].label}:</b> {ARCHETYPES[archetype].blurb} Changes apply from the next point.
            </p>
          </Section>
          <Section title="Opponent level">
            <Segmented
              value={difficulty}
              options={(Object.keys(DIFFICULTY) as Difficulty[]).map((d) => ({ id: d, label: DIFFICULTY[d].label }))}
              onChange={setDifficulty}
            />
            <p className="mt-1.5 text-[11px] text-slate-500">{DIFFICULTY[difficulty].blurb}</p>
          </Section>
          <Section title="Start each point with">
            <Segmented
              value={startKind}
              options={[
                { id: 'serve', label: 'Their serve' },
                { id: 'rally', label: 'A rally ball' },
              ]}
              onChange={setStartKind}
            />
          </Section>
          <Section title="Coaching">
            <Toggle checked={coachHints} onChange={setCoachHints}>
              Coach hints on (show the heatmap and best spots before you choose)
            </Toggle>
            <div className="mt-2.5">
              <Segmented
                label="Hint lens"
                value={hintLens}
                options={HEATMAP_MODES.map((m) => ({ id: m.id, label: m.label }))}
                onChange={setHintLens}
              />
              <p className="mt-1.5 text-[11px] text-slate-500">
                Read the court yourself first: after you hit, the heatmap and the Safe · Balanced · Attack targets are revealed. Choices are graded on Win %.
              </p>
            </div>
          </Section>
        </div>
      </aside>

      {/* Centre: court */}
      <section className="order-1 flex min-w-0 items-center justify-center lg:order-none lg:min-h-0" aria-label="Court">
        <PlayCourt
          state={rally}
          display={display}
          heatmap={courtHeatmap}
          selected={selected}
          recoveryPos={recoveryPos}
          showRecoveryHint={showRecHint}
          preview={preview}
          positionHint={inc && showPosHint ? posHint : null}
          review={review && showReview ? review : null}
          aim={aim}
          aimInfo={aimInfo}
          onAim={setAim}
          posReveal={posReveal}
          recReveal={recReveal}
          onPickCell={setCellId}
          onMoveYou={setRecoveryPos}
        />
      </section>

      {/* Right: the action for this phase */}
      <aside className="order-2 min-w-0 min-h-0 overflow-y-auto rounded-xl border border-white/10 bg-white/[0.03] p-4 lg:order-none" aria-live="polite">
        <div className="flex flex-col gap-4">
          <Scoreboard match={match} server={rally.start === 'serve' ? rally.server : null} replaying={replaying} />

          {rally.phase === 'serve' && (
            <Card step={rally.secondServe ? 'Second serve' : 'Your serve'} title={`${rally.secondServe ? 'Second serve' : 'Serve'} into their ${rally.side} court`}>
              <Segmented
                value={serveStyle}
                options={(Object.keys(YOUR_SERVE) as YourServeStyle[]).map((k) => ({ id: k, label: `${YOUR_SERVE[k].label} ${YOUR_SERVE[k].speedKmh}` }))}
                onChange={setServeStyle}
              />
              <p className="text-xs text-slate-400">{YOUR_SERVE[serveStyle].blurb}</p>
              <p className="text-xs text-slate-300">
                Their backhand is the <b className="text-white">{theirBackhandWide ? 'wide' : 'T'}</b> side of this box.
                {(coachHints || rally.secondServe) &&
                  (rally.secondServe
                    ? ' Second serve: kick, at least 0.6 m inside the lines, to the backhand or body.'
                    : ' First serve: go for the backhand corner with some margin, or the T to open the court for your +1.')}
              </p>
              {aim ? (
                <p className="text-xs text-slate-400">
                  Aim: <b className="text-white">{SERVE_TYPE_LABEL[aimType!]}</b> · <b className="text-white">{pct0(aimIn ?? 0)}</b> to go in
                  {(aimIn ?? 0) < 0.5 && <span className="text-rose-300"> · very close to the lines</span>}
                </p>
              ) : (
                <p className="text-xs font-medium text-amber-200">↑ Click in the highlighted box on their side to aim.</p>
              )}
              <PrimaryButton onClick={serve} disabled={!aim}>
                {aim ? `Serve ${SERVE_TYPE_LABEL[aimType!]} ▸` : 'Pick a target first'}
              </PrimaryButton>
            </Card>
          )}

          {rally.phase === 'ready' && (
            <Card
              step={replaying ? 'Replay' : 'New point'}
              title={rally.start === 'serve' ? `Their serve to your ${rally.side} court` : 'Rally ball from their baseline'}
            >
              <p>
                {rally.start === 'serve'
                  ? 'Drag YOU (or click your half) to where you want to stand to return, then start. The highlighted box is where the serve has to land.'
                  : 'Both of you start near the baseline. Drag YOU to your ready spot, then start: they feed a neutral rally ball.'}
              </p>
              <PrimaryButton onClick={start}>Start point ▸</PrimaryButton>
            </Card>
          )}

          {rally.phase === 'position' && inc && (
            <Card step={inc.serve ? 'Return' : 'Incoming'} title={`${inc.label} — where do you meet it?`}>
              <p>
                {Math.round(inc.path.speedKmh)} km/h, bouncing up to {inc.path.points[inc.path.peakIndex]!.h.toFixed(1)} m. Dashed is the flight, the
                yellow ring the bounce, then <span style={{ color: STAGE_COLOUR.rising }}>rising</span> →{' '}
                <span style={{ color: STAGE_COLOUR.peak }}>top</span> → <span style={{ color: STAGE_COLOUR.falling }}>dropping</span>.
              </p>
              <div>
                <div className="mb-1 text-[11px] text-slate-400">Pick a stance, or drag YOU anywhere along the path:</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {stances.map((st) => (
                    <button
                      key={st.stance}
                      type="button"
                      disabled={!st.ok}
                      onClick={() => setRecoveryPos(st.body)}
                      title={st.ok ? undefined : "Can't take it there from where you are"}
                      className="rounded-lg border border-white/15 px-1.5 py-1.5 text-xs text-slate-200 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <div className="font-semibold">{STANCE_LABEL[st.stance]}</div>
                      <div className="text-[10px]" style={{ color: STAGE_COLOUR[STANCE_STAGE[st.stance]] }}>
                        {st.preview ? `${st.preview.heightM.toFixed(1)} m · ${st.preview.wing === 'forehand' ? 'FH' : 'BH'}` : '—'}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
              <PreviewBox preview={preview} />
              <div className="flex gap-2">
                {!coachHints && <SecondaryButton onClick={() => setShowPosHint((h) => !h)}>{showPosHint ? 'Hide hint' : 'Show hint'}</SecondaryButton>}
                {showPosHint && posHint && <SecondaryButton onClick={() => setRecoveryPos(posHint)}>Go to hint</SecondaryButton>}
                <PrimaryButton onClick={setPosition}>{preview?.reachable ? 'Play it from here ▸' : 'Play it anyway ▸'}</PrimaryButton>
              </div>
            </Card>
          )}

          {rally.phase === 'decide' && rally.ball && (
            <Card step={servingPoint && youShots.length === 0 ? 'Serve +1' : `Shot ${youShots.length + 1}`} title="Your ball — pick a target">
              {lastOpp && (
                <p>
                  {shotName(lastOpp, rally.oppProfile)} → your{' '}
                  <b className="text-white">{rally.ball.volleying ? `${rally.ball.wing} volley` : rally.ball.wing}</b> at{' '}
                  {rally.ball.incoming.heightM.toFixed(1)} m, {Math.round(rally.ball.incoming.speedKmh)} km/h. You're{' '}
                  <b className="text-white">{FOOTWORK_LABEL[rally.ball.footwork].toLowerCase()}</b>.
                </p>
              )}
              <div role="radiogroup" aria-label="Shot" className="flex flex-wrap gap-1.5">
                {options.map((o) => {
                  const on = o.shot === activeOpt?.shot;
                  return (
                    <button
                      key={o.shot}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setShot(o.shot)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                        on ? 'border-lime-300/70 bg-lime-300/15 text-white' : 'border-white/15 text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      {resolveShotModel(o.shot, rally.youProfile).label}
                      {o === autoOpt && <span className="ml-1.5 text-[10px] text-slate-400">AUTO</span>}
                      {hintVisible && o === recommended && <span className="ml-1.5 text-[10px] text-lime-300">BEST</span>}
                    </button>
                  );
                })}
              </div>
              {options.length > 1 && <p className="-mt-1 text-[11px] text-slate-500">AUTO is the natural shot for this ball; tap another to override.</p>}
              <div className="text-xs text-slate-400">
                {selected ? (
                  <>
                    Target: <b className="text-white">{targetPhrase(selected)}</b>
                    {hintVisible && <TargetStats r={selected} />}
                  </>
                ) : (
                  <span className="font-medium text-amber-200">↑ Click a target on their half of the court to aim.</span>
                )}
              </div>
              <div className="flex gap-2">
                {!coachHints && (
                  <SecondaryButton onClick={() => setShowHint((h) => !h)}>{showHint ? 'Hide hint' : 'Show hint'}</SecondaryButton>
                )}
                <PrimaryButton onClick={hit} disabled={!selected}>
                  {selected ? `Hit ${selected.metrics.directionLabel.toLowerCase()} ▸` : 'Pick a target first'}
                </PrimaryButton>
              </div>
              {hintVisible && recommended && (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-black/20 p-2">
                  <p className="text-[11px] text-slate-300">
                    Hint ({HEATMAP_MODES.find((m) => m.id === hintLens)?.label}): {resolveShotModel(recommended.shot, rally.youProfile).label},{' '}
                    {targetPhrase(recommended.heatmap.best).toLowerCase()}.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setShot(recommended.shot);
                      setCellId(recommended.heatmap.best.cell.id);
                    }}
                    className="shrink-0 rounded-md border border-sky-400/40 px-2 py-1 text-[11px] font-medium text-sky-100 hover:bg-sky-400/15"
                  >
                    Aim at hint
                  </button>
                </div>
              )}
            </Card>
          )}

          {rally.phase !== 'over' && <FootworkFeedback meet={lastMeet} recover={lastRec} phase={rally.phase} />}

          {(rally.phase === 'recover' || rally.phase === 'over') && lastShot?.by === 'you' && (
            <ShotFeedback s={lastShot} you={rally.youProfile} review={review} showOnCourt={showReview} onShowOnCourt={setShowReview} />
          )}
          {rally.phase === 'position' && lastYour && <ShotFeedback s={lastYour} you={rally.youProfile} review={null} />}

          {rally.phase === 'recover' && rally.recover && (
            <Card step="Recover" title={lastShot?.shot === 'serve' ? 'Serve in — recover for the return' : 'Where do you recover to?'}>
              {lastShot?.shot === 'serve' && (
                <p className="text-xs text-slate-400">
                  {lastShot.shotLabel} ({pct0(lastShot.makeProb)} to go in). Next: their return, then your Serve +1.
                </p>
              )}
              <p>Your ball is in and they're getting to it. Drag YOU inside the blue circle: that's as far as you get before they hit.</p>
              <p className="text-xs text-slate-400">You: {spotPhrase(recoveryPos)}</p>
              <div className="flex gap-2">
                {!coachHints && (
                  <SecondaryButton onClick={() => setShowRecHint((h) => !h)}>{showRecHint ? 'Hide hint' : 'Show hint'}</SecondaryButton>
                )}
                <PrimaryButton onClick={ready}>Ready ▸</PrimaryButton>
              </div>
            </Card>
          )}

          {rally.phase === 'over' && rally.result && (
            <PointRecap state={rally} onNext={match.winner && !replaying ? startMatch : nextPoint} nextLabel={match.winner && !replaying ? 'New match ▸' : 'Next point ▸'} onReplay={replay} />
          )}

          <Timeline shots={rally.shots} />
        </div>
      </aside>
    </main>
  );
}

// ── Pieces ───────────────────────────────────────────────────────────────────
function Scoreboard({ match, server, replaying }: { match: MatchScore; server: 'you' | 'opp' | null; replaying: boolean }) {
  const pressure = pressureLabel(match);
  const rows: { who: 'you' | 'opp'; name: string }[] = [
    { who: 'you', name: 'You' },
    { who: 'opp', name: 'Opp' },
  ];
  const i = (w: 'you' | 'opp') => (w === 'you' ? 0 : 1);
  return (
    <section className="rounded-xl border border-white/10 bg-black/30 p-2.5" aria-label="Score">
      <table className="w-full font-mono text-sm">
        <tbody>
          {rows.map((r) => (
            <tr key={r.who} className={match.winner === r.who ? 'text-lime-200' : 'text-slate-200'}>
              <td className="w-4 text-center text-lime-300">{server === r.who ? '●' : ''}</td>
              <td className="pr-2 font-sans text-xs font-semibold">{r.name}</td>
              {match.sets.map((g, k) => (
                <td key={k} className={`w-6 text-center ${g[i(r.who)]! > g[1 - i(r.who)]! ? 'text-white' : 'text-slate-500'}`}>
                  {g[i(r.who)]}
                </td>
              ))}
              {!match.winner && <td className="w-6 text-center text-white">{match.games[i(r.who)]}</td>}
              <td />
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-1 flex items-center justify-between gap-2 text-xs">
        <span className="font-mono text-base font-semibold text-white">
          {match.winner ? (match.winner === 'you' ? 'You win the match' : 'They win the match') : match.tiebreak ? `Tiebreak ${pointLabel(match)}` : pointLabel(match)}
        </span>
        {replaying ? (
          <span className="text-slate-400">replay — not scored</span>
        ) : (
          pressure &&
          !match.winner && (
            <span className={`rounded-full px-2 py-0.5 font-semibold ${pressure.who === 'you' ? 'bg-lime-300 text-[var(--on-accent,#0b1411)]' : 'bg-rose-500 text-white'}`}>
              {pressure.label}
              {pressure.who === 'opp' ? ' against' : ''}
            </span>
          )
        )}
      </div>
    </section>
  );
}

function shotName(s: PlayShot, p: PlayerProfile): string {
  return s.shot === 'serve'
    ? `Their ${s.shotLabel.toLowerCase().replace('the t', 'the T')}`
    : `Their ${resolveShotModel(s.shot, p).shortLabel} ${s.directionLabel.toLowerCase()}`;
}


const STAGE_TEXT: Record<PathStage, string> = { air: 'on the volley', rising: 'on the rise', peak: 'at the top of the bounce', falling: 'as it drops' };

function PreviewBox({ preview }: { preview: PositionPreview | null }) {
  if (!preview) return <p className="text-xs text-rose-200">Nowhere on your side to play this ball from there.</p>;
  return (
    <div className={`rounded-lg p-2 text-xs ${preview.reachable ? 'bg-black/20 text-slate-200' : 'bg-rose-500/15 text-rose-200'}`}>
      {preview.reachable ? (
        <>
          <b className="text-white">{preview.volleying ? 'Volley' : preview.wing === 'forehand' ? 'Forehand' : 'Backhand'}</b> {STAGE_TEXT[preview.stage]},{' '}
          {preview.heightM.toFixed(1)} m high · {FOOTWORK_LABEL[preview.footwork].toLowerCase()}
          <div className="mt-0.5 text-slate-400">
            Run {preview.runM.toFixed(1)} m in {preview.timeS.toFixed(2)} s ({Math.round(preview.ratio * 100)}% of your speed) · ball {preview.gapM.toFixed(1)} m
            from you
          </div>
        </>
      ) : (
        <>
          <b>{preview.problem}.</b> Run {preview.runM.toFixed(1)} m in {preview.timeS.toFixed(2)} s, ball {preview.gapM.toFixed(1)} m away.
        </>
      )}
    </div>
  );
}

/** Make % · Win % · Opp reach for a target. */
function TargetStats({ r }: { r: CellResult }) {
  return (
    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
      <StatusBadge status={r.status} />
      <span>
        Make <b className="text-slate-200">{pct0(r.metrics.makeProb)}</b>
      </span>
      <span>
        Win <b className="text-slate-200">{pct0(r.metrics.pointWinProb)}</b>
      </span>
      <span>
        Opp reach <b className="text-slate-200">{reachWord(r.metrics.reachRatio)}</b>
      </span>
    </span>
  );
}

function Card({ step, title, children }: { step: string; title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 rounded-xl border border-lime-300/25 bg-lime-300/[0.04] p-3.5 text-sm text-slate-200">
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-lime-300/80">{step}</div>
        <h2 className="text-base font-semibold text-white">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function PrimaryButton({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex-1 rounded-lg bg-lime-300 px-3 py-2 text-sm font-semibold text-[var(--on-accent,#0b1411)] hover:bg-lime-200 disabled:cursor-not-allowed disabled:border disabled:border-dashed disabled:border-white/20 disabled:bg-transparent disabled:font-medium disabled:text-slate-400"
    >
      {children}
    </button>
  );
}

function SecondaryButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="rounded-lg border border-white/20 px-3 py-2 text-sm text-slate-200 hover:bg-white/10">
      {children}
    </button>
  );
}

function GradeBadge({ grade, short }: { grade: Grade; short?: boolean }) {
  const g = GRADE_STYLE[grade];
  const label = short ? { great: 'Great', good: 'Good', ok: 'OK', poor: 'Poor' }[grade] : g.label;
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${g.cls}`}>{label}</span>;
}

const GRADE_POINTS: Record<Grade, number> = { great: 3, good: 2, ok: 1, poor: 0 };
const footPct = (gs: Grade[]) => (gs.length ? Math.round((100 * gs.reduce((a, g) => a + GRADE_POINTS[g], 0)) / (3 * gs.length)) : null);

/** Running footwork score: meeting the ball and recovering, 0–100. */
function FootworkScore({ meet, recover }: { meet: Grade[]; recover: Grade[] }) {
  const all = footPct([...meet, ...recover]);
  const m = footPct(meet);
  const r = footPct(recover);
  return (
    <div className="mt-2.5 rounded-lg bg-black/20 p-2 text-xs">
      <div className="flex items-baseline justify-between">
        <span className="text-slate-400">Footwork score</span>
        <span className="font-mono text-xl font-semibold text-sky-200">{all ?? '—'}</span>
      </div>
      <div className="mt-0.5 flex justify-between text-[11px] text-slate-400">
        <span>Meeting the ball {m ?? '—'} ({meet.length})</span>
        <span>Recovery {r ?? '—'} ({recover.length})</span>
      </div>
    </div>
  );
}

const STAGE_SHORT: Record<PathStage, string> = { air: 'volley', rising: 'on the rise', peak: 'at the top', falling: 'dropping' };

/** The latest footwork decisions, graded against the best available. Shown first: positioning matters most. */
function FootworkFeedback({
  meet,
  recover,
  phase,
}: {
  meet: PositionGrade | null;
  recover: { offByM: number; grade: Grade; radiusM: number } | null;
  phase: RallyState['phase'];
}) {
  if (!meet && !recover) return null;
  if (phase === 'ready' || phase === 'serve') return null;
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-sky-300/25 bg-sky-300/[0.05] p-3 text-xs text-slate-300">
      <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-sky-200/80">Footwork</div>
      {meet && (
        <div className="flex items-start justify-between gap-2">
          <div>
            <b className="text-white">Meeting the ball.</b>{' '}
            {meet.mine?.reachable
              ? `You: ${meet.mine.wing}, ${STAGE_SHORT[meet.mine.stage]}, ${meet.mine.heightM.toFixed(1)} m, ${FOOTWORK_LABEL[meet.mine.footwork].toLowerCase()}.`
              : "You: couldn't reach it from there."}{' '}
            {meet.bestPreview && meet.grade !== 'great' && (
              <span className="text-sky-100">
                Best: {meet.bestPreview.wing}, {STAGE_SHORT[meet.bestPreview.stage]}, {meet.bestPreview.heightM.toFixed(1)} m,{' '}
                {FOOTWORK_LABEL[meet.bestPreview.footwork].toLowerCase()} (◆ on court).
              </span>
            )}
          </div>
          <GradeBadge grade={meet.grade} short />
        </div>
      )}
      {recover && (
        <div className="flex items-start justify-between gap-2">
          <div>
            <b className="text-white">Recovery.</b> {recover.offByM.toFixed(1)} m from the best spot you could reach (you had time to move {recover.radiusM.toFixed(1)} m).
            {recover.grade !== 'great' && <span className="text-violet-200"> Best is on the bisector of their possible replies (◆).</span>}
          </div>
          <GradeBadge grade={recover.grade} short />
        </div>
      )}
    </section>
  );
}

/** How your last shot compared with the best options for that ball (revealed after you commit). */
function ShotFeedback({
  s,
  you,
  review,
  showOnCourt,
  onShowOnCourt,
}: {
  s: PlayShot;
  you: PlayerProfile;
  review: ShotReview | null;
  showOnCourt?: boolean;
  onShowOnCourt?: (v: boolean) => void;
}) {
  if (!s.best || !s.grade) return null;
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-3.5 text-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Your last shot</div>
        <GradeBadge grade={s.grade} />
      </div>
      <p className="text-slate-200">
        {s.shot === 'serve' ? s.shotLabel : resolveShotModel(s.shot, you).label}, {s.directionLabel.toLowerCase()} —{' '}
        <b className={s.outcome === 'in' ? 'text-lime-200' : 'text-rose-300'}>{s.outcome === 'in' ? 'in' : s.outcome}</b>.
      </p>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg bg-black/20 p-2">
          <div className="flex items-center justify-between text-slate-400">
            Yours {s.status && <StatusBadge status={s.status} />}
          </div>
          <div className="font-mono text-base text-white">{pct0(s.pointWinProb)} win</div>
          <div className="text-slate-500">{pct0(s.makeProb)} make</div>
        </div>
        <div className="rounded-lg bg-black/20 p-2">
          <div className="flex items-center justify-between text-slate-400">
            Best {s.best.status && <StatusBadge status={s.best.status} />}
          </div>
          <div className="font-mono text-base text-white">{pct0(s.best.pointWinProb)} win</div>
          <div className="text-slate-500">
            {s.best.shot === s.shot ? '' : `${s.best.shotLabel.split(' (')[0]}, `}
            {s.best.directionLabel.toLowerCase()}
          </div>
        </div>
      </div>
      {review && (
        <div className="rounded-lg bg-black/20 p-2 text-xs">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-300">Top targets for that ball</span>
            {onShowOnCourt && (
              <label className="flex cursor-pointer items-center gap-1 text-[11px] text-slate-400">
                <input type="checkbox" checked={!!showOnCourt} onChange={(e) => onShowOnCourt(e.target.checked)} className="accent-lime-300" />
                on court
              </label>
            )}
          </div>
          <ul className="flex flex-col gap-1">
            {review.lensBests.map((l) => (
              <li key={l.mode} className="flex items-center gap-1.5 text-slate-300">
                <span className="w-4 text-center font-bold text-white">{LENS_LETTER[l.mode]}</span>
                <span className="min-w-0 flex-1 truncate">
                  {resolveShotModel(l.shot, you).shortLabel}, {targetPhrase(l.result).toLowerCase()}
                </span>
                <span className="shrink-0 font-mono text-slate-400">
                  {pct0(l.result.metrics.makeProb)} / {pct0(l.result.metrics.pointWinProb)}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-1 text-[10.5px] text-slate-500">S Safe · B Balanced · A Attack — make % / win %</div>
        </div>
      )}
      <p className="text-xs leading-relaxed text-slate-400">{s.explanation}</p>
    </section>
  );
}

function PointRecap({ state, onNext, nextLabel, onReplay }: { state: RallyState; onNext: () => void; nextLabel: string; onReplay: () => void }) {
  const r = state.result!;
  const won = r.winner === 'you';
  const mine = state.shots.filter((s) => s.by === 'you' && s.best);
  const coach = turningPoint(state);
  return (
    <section className={`flex flex-col gap-3 rounded-xl border p-3.5 text-sm ${won ? 'border-emerald-400/40 bg-emerald-400/10' : 'border-rose-400/40 bg-rose-400/10'}`}>
      <div>
        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-300">
          <span>Point over · {state.shots.length} shots</span>
          <span className="rounded-full border border-white/25 px-2 py-0.5 normal-case tracking-normal">{END_LABEL[r.kind]}</span>
        </div>
        <h2 className="text-lg font-semibold text-white">{won ? 'You win the point' : 'They win the point'}</h2>
        <p className="text-slate-200">{r.reason}</p>
      </div>
      {coach && (
        <p className="rounded-lg border border-sky-300/25 bg-sky-300/10 p-2 text-xs leading-relaxed text-sky-50">
          <b>Coach:</b> {coach}
        </p>
      )}
      <FootworkList shots={state.shots} />
      {mine.length > 0 && (
        <ol className="flex flex-col gap-1.5 text-xs">
          {mine.map((s, i) => (
            <li key={i} className="rounded-lg bg-black/20 p-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-200">
                  {i + 1}. {s.shotLabel.split(' (')[0]}, {s.directionLabel.toLowerCase()}
                </span>
                {s.grade && <GradeBadge grade={s.grade} />}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-slate-400">
                <span>You</span>
                {s.status && <StatusBadge status={s.status} />}
                <span>{pct0(s.pointWinProb)}</span>
                <span className="text-slate-600">vs</span>
                <span>best {s.best ? s.best.directionLabel.toLowerCase() : ''}</span>
                {s.best && <StatusBadge status={s.best.status} />}
                <span>{pct0(s.best?.pointWinProb ?? 0)}</span>
              </div>
              {s.recovery && <div className="mt-0.5 text-slate-500">Recovered {s.recovery.offByM.toFixed(1)} m from the best spot</div>}
            </li>
          ))}
        </ol>
      )}
      <div className="flex gap-2">
        <SecondaryButton onClick={onReplay}>↺ Replay this point</SecondaryButton>
        <PrimaryButton onClick={onNext}>{nextLabel}</PrimaryButton>
      </div>
    </section>
  );
}

function Timeline({ shots }: { shots: PlayShot[] }) {
  if (!shots.length) return null;
  return (
    <section>
      <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">This rally</h3>
      <ol className="flex flex-col gap-1 text-xs">
        {shots.map((s, i) => (
          <li key={i} className="flex items-center justify-between gap-2">
            <span className={s.by === 'you' ? 'text-lime-200' : 'text-slate-300'}>
              {i + 1}. {s.by === 'you' ? 'You' : 'Opp'} · {s.shotLabel.split(' (')[0]}
              {s.shot === 'serve' ? '' : ` ${s.directionLabel.toLowerCase()}`}
            </span>
            <span className={s.outcome === 'in' ? 'text-slate-400' : 'font-semibold text-rose-300'}>{s.outcome}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Every footwork decision of the point, in order. */
function FootworkList({ shots }: { shots: PlayShot[] }) {
  const items: { text: string; grade: Grade }[] = [];
  for (const s of shots) {
    if (s.positioning) items.push({ text: `Met their ${s.shot === 'serve' ? 'serve' : s.shotLabel.split(' (')[0]!.replace(/^Semi-Western |^Eastern |^Western |^Continental /, '').toLowerCase()}`, grade: s.positioning.grade });
    if (s.recovery) items.push({ text: `Recovered after your ${s.shot === 'serve' ? 'serve' : 'shot'} (${s.recovery.offByM.toFixed(1)} m off)`, grade: s.recovery.grade });
  }
  if (!items.length) return null;
  return (
    <div className="rounded-lg bg-black/20 p-2 text-xs">
      <div className="mb-1 font-semibold text-sky-200">Footwork this point</div>
      <ol className="flex flex-col gap-1">
        {items.map((it, i) => (
          <li key={i} className="flex items-center justify-between gap-2 text-slate-300">
            <span>{it.text}</span>
            <GradeBadge grade={it.grade} short />
          </li>
        ))}
      </ol>
    </div>
  );
}
