import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import type { ProfiledRole, Profiles } from '../../appTypes';
import type { Vec2 } from '../../engine/courtGeometry';
import { HEATMAP_MODES, type CellResult, type HeatmapMode } from '../../engine/heatmapCalculator';
import { ARCHETYPES, type Archetype } from '../../engine/rally/archetypes';
import { STANCE_LABEL, STANCE_STAGE, hintPosition, previewPosition, stancePositions, type PathStage, type PositionGrade, type PositionPreview } from '../../engine/rally/ballPath';
import { turningPoint } from '../../engine/rally/coach';
import { newMatch, pointLabel, pressureLabel, pressureTip, serverFor, sideFor, type MatchScore } from '../../engine/rally/scoring';
import { PATTERNS, patternScore, type PatternCheck, type PatternId, type PatternShot } from '../../engine/drills/patterns';
import type { CellMetrics } from '../../engine/heatmapCalculator';
import { advance, newSession, withPoint, type FlowConfig, type PointSession } from '../../engine/rally/pointFlow';
import { SERVE_TYPE_LABEL, YOUR_SERVE, classifyServe, sideForPoint, yourServeInProb, type YourServeStyle } from '../../engine/rally/serve';
import { nearWing } from '../../engine/shotModels';
import { rotate } from '../../engine/perspective';
import {
  DIFFICULTY,
  confirmPosition,
  confirmRecovery,
  lateToBall,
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
import { focusCues } from '../../engine/rally/sessionLog';
import { StatusBadge } from '../StatusBadge';
import type { TrainerId } from '../../engine/drills/tracker';
import { gradeLive, gradeToDrill, intentShot, lensMapsFor, liveCategory, scenarioFromRally, type LiveSelection } from '../../engine/drills/live';
import { gradePlacement, type PlacementResult } from '../../engine/drills/placement';
import { INTENT_LABEL, INTENT_BLURB, cardsOf, type DrillCategory, type DrillGrade, type Intent } from '../../engine/drills/scenarios';
import { difficultyAnchor } from '../../engine/drills/selection';
import { DEFAULT_ZONE_GRID, nearZoneAt, zoneById, zoneLabel, zoneValues, zonesFor, type ZoneGridId, type ZoneId } from '../../engine/drills/zones';
import { GamePlan } from '../drills/TrainerSettings';
import { positionAt, spotTag } from '../../engine/drills/tactics';
import { reviewPoint } from '../../engine/rally/review';
import { PointReview } from './PointReview';

/** Position & placement game: which decisions are yours. */
export type GameControl = 'both' | 'position' | 'target';
import { drillLog } from '../drills/drillStore';
import { DRILL_STATUS, LiveSelectionResult, LiveZoneResult } from '../drills/LiveFeedback';
import { Section, Segmented, Sheet, SummaryBar, Toggle, pct0 } from '../ui';
import { bool, oneOf, usePersistentState } from '../persist';
import { LENS_LETTER, PlayCourt, STAGE_COLOUR } from './PlayCourt';

const END_LABEL: Record<EndKind, string> = {
  ace: 'Ace',
  winner: 'Winner',
  'forced-error': 'Forced error',
  'unforced-error': 'Unforced error',
  'double-fault': 'Double fault',
  unreachable: 'Out of reach',
  limit: 'Rally limit',
};

/** The opponent's last ball that wasn't a fault. */
const lastOppShot = (st: RallyState) => [...st.shots].reverse().find((x) => x.by === 'opp' && !x.fault);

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
  trainer,
  setupTop,
  barLead,
  summaryExtra = [],
  zoneGrid = DEFAULT_ZONE_GRID,
  control,
  pattern = null,
  shotClock = null,
  scope,
}: {
  profiles: Profiles;
  onProfile: (role: ProfiledRole, patch: Partial<PlayerProfile>) => void;
  display: DisplaySettings;
  archetype: Archetype;
  onArchetype: (a: Archetype) => void;
  /** Live trainer: the rally runs itself except for this one decision. Absent = Tactical Rally. */
  trainer?: TrainerId;
  /** Trainer: extra setup shown first in the Setup sheet. */
  setupTop?: ReactNode;
  /** Shown first in the summary bar above the court (the trainer's Live / Drills switch). */
  barLead?: ReactNode;
  /** Trainer: extra items for the summary bar (grid, control). */
  summaryExtra?: ReactNode[];
  /** Placement trainer: target zone size. */
  zoneGrid?: ZoneGridId;
  /** Position & placement game: which decisions are yours (default both). */
  control?: GameControl;
  /** Pattern drill: every shot is checked against this pattern. */
  pattern?: PatternId | null;
  /** Quick play: seconds to meet the ball and pick a target, or null for no clock. */
  shotClock?: number | null;
  /** Storage scope for remembered setup (defaults to the trainer, or the rally). */
  scope?: string;
}) {
  // Setup is remembered between visits, separately for the rally and each trainer.
  const k = (name: string) => `play.${scope ?? trainer ?? 'rally'}.${name}`;
  const [difficulty, setDifficulty] = usePersistentState<Difficulty>(k('difficulty'), 'club', oneOf(Object.keys(DIFFICULTY) as Difficulty[]));
  const [startKind, setStartKind] = usePersistentState<StartKind>(k('start'), 'serve', oneOf(['serve', 'rally'] as const));
  const [coachHints, setCoachHints] = usePersistentState(k('coachHints'), false, bool);
  const [hintLens, setHintLens] = usePersistentState<HeatmapMode>(k('hintLens'), 'expected-value', oneOf(HEATMAP_MODES.map((m) => m.id)));
  const [bestOf, setBestOf] = usePersistentState<1 | 3>(k('bestOf'), 1, oneOf([1, 3] as const));
  const [serveStyle, setServeStyle] = useState<YourServeStyle>('flat');
  const [aim, setAim] = useState<Vec2 | null>(null);
  // The point, the score and this session's tallies move together (see pointFlow.ts).
  const [session, setSession] = useState<PointSession>(() =>
    newSession(newPoint({ seed: newSeed(), difficulty: 'club', youProfile: profiles.hitter, oppProfile: profiles.opponent, server: trainer ? 'opp' : 'you', side: 'deuce' })),
  );
  const { rally, pointStart, replaying, match, tally, foot } = session;
  const [showHint, setShowHint] = useState(false);
  const [showRecHint, setShowRecHint] = useState(false);
  const [showPosHint, setShowPosHint] = useState(false);
  const [showReview, setShowReview] = usePersistentState(k('showReview'), true, bool);
  const [shot, setShot] = useState<ShotTypeId | null>(null);
  const [cellId, setCellId] = useState<string | null>(null);
  const [recoveryPos, setRecoveryPos] = useState<Vec2>(() => session.rally.you);
  const [focusPick, setFocus] = usePersistentState<'full' | 'footwork'>(k('focus'), 'full', oneOf(['full', 'footwork'] as const));
  // The Positioning trainer is the footwork focus: the engine plays every shot for you.
  // Position & placement game (both trainers): you position, aim at zones and recover, or just one of those.
  const game = trainer === 'positioning' || trainer === 'placement';
  const ctl: GameControl | null = game ? (control ?? 'both') : null;
  const zoneTargets = ctl === 'both' || ctl === 'target';
  const focus = ctl === 'position' ? 'footwork' : focusPick;
  const autoMeet = trainer === 'selection' || ctl === 'target';
  /** Quick play (zone game, you control both): move, then tap a zone to meet the ball and hit it in one go. */
  const quick = game && ctl === 'both';
  const [reviewIdx, setReviewIdx] = useState<number | null>(null);
  const [autoPlay, setAutoPlay] = useState(false);
  const [autoReview, setAutoReview] = usePersistentState(k('autoReview'), false, bool);
  const [firstServer, setFirstServer] = usePersistentState<'you' | 'opp' | 'random'>(k('firstServer'), 'you', oneOf(['you', 'opp', 'random'] as const));
  const [zonePick, setZonePick] = useState<ZoneId | null>(null);
  // Live placement ratings this visit, per persona.
  const [zoneLog, setZoneLog] = useState<{ archetype: Archetype; rating: number; grade: DrillGrade }[]>([]);
  const [liveResult, setLiveResult] = useState<
    { kind: 'placement'; r: PlacementResult; shape: string; check: PatternCheck | null } | { kind: 'selection'; sel: LiveSelection; pick: Intent } | null
  >(null);
  const [setupOpen, setSetupOpen] = useState(false);
  // Pattern drill: this point's shots against the pattern, and this visit's point scores.
  const [patternShots, setPatternShots] = useState<{ shot: PatternShot; check: PatternCheck }[]>([]);
  const [patternPoints, setPatternPoints] = useState<number[]>([]);
  const record = (category: DrillCategory, grade: DrillGrade, which: TrainerId | undefined = trainer) => {
    if (!which || replaying) return;
    drillLog.append({ trainer: which, category, scenario: 'live', grade, at: new Date().toISOString() });
    // Phones: a short buzz for Go, a double for Risky, a longer double for Avoid.
    try {
      navigator.vibrate?.(grade === 'go' ? 15 : grade === 'risky' ? [15, 60, 15] : [45, 50, 45]);
    } catch {
      /* not supported */
    }
  };
  const zoneCount = zonesFor(zoneGrid).length;

  // ── Decide: your options, the auto-inferred shot, the hint.
  // Big points change the advice: facing one, hints switch to the Safe lens.
  const ptip = !trainer && !match.winner && !replaying ? pressureTip(match) : null;
  const lens: HeatmapMode = ptip?.lens ?? hintLens;
  const options = useMemo(() => (rally.phase === 'decide' ? yourOptions(rally, lens) : []), [rally, lens]);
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

  // ── Live Shot Selection: the current ball as a drill, graded per intent.
  const liveSel = useMemo(() => {
    if (trainer !== 'selection' || rally.phase !== 'decide') return null;
    const sc = scenarioFromRally(rally);
    return sc ? gradeLive(sc, difficultyAnchor(sc, rally.youProfile, rally.oppProfile)) : null;
  }, [trainer, rally]);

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

  const flow: FlowConfig = { autoMeet, autoHit: focus === 'footwork', trackFootwork: game && ctl !== 'target', scored: !trainer };
  const apply = (incoming: RallyState) => {
    const { session: nextSession, effects, ended } = advance(session, incoming, flow);
    const next = nextSession.rally;
    for (const e of effects) {
      if (e.kind === 'drill') record(e.category, e.grade, e.trainer);
      else sessionLog.append(e.entry);
    }
    setSession(nextSession);
    if (next.phase === 'serve' && next.secondServe && !rally.secondServe) setServeStyle('kick');
    setShowHint(false);
    setShot(null);
    setCellId(null);
    setZonePick(null);
    if (next.phase === 'decide' || next.phase === 'ready' || next.phase === 'serve' || next.phase === 'position') setLiveResult(null);
    setReviewIdx(null);
    setAutoPlay(false);
    // Point over: replay it decision by decision (game trainers, when the toggle is on).
    if (ended && game && autoReview) {
      setReviewIdx(0);
      setAutoPlay(true);
    }
    if (next.phase === 'position') {
      setRecoveryPos(next.you);
      setShowPosHint(coachHints);
    }
    if (next.phase === 'recover' && next.recover) {
      setRecoveryPos(next.recover.from);
      setShowRecHint(coachHints);
    }
  };

  // Pattern drill: score the point once it ends (after this point's last shot is in state).
  useEffect(() => {
    if (rally.phase !== 'over' || !pattern || replaying || !patternShots.length) return;
    setPatternPoints((ps) => [...ps, patternScore(patternShots.map((x) => x.check))!]);
    // Once per finished point: the rally object only changes when the point moves on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rally]);

  // Shot clock (quick play): meet the ball and pick a target in time, or it gets past you.
  const clockOn = quick && !!shotClock && rally.phase === 'position' && reviewIdx === null;
  useEffect(() => {
    if (!clockOn || !shotClock) return;
    const t = window.setTimeout(() => apply(lateToBall(rally)), shotClock * 1000);
    return () => window.clearTimeout(t);
    // apply reads the latest render's state; the clock restarts only for a new ball.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clockOn, rally, shotClock]);

  // A replay keeps the original point's settings; otherwise the current setup applies.
  const start = () =>
    apply(
      startPoint(
        replaying
          ? { ...rally, you: recoveryPos }
          : {
              ...rally,
              you: recoveryPos,
              youProfile: profiles.hitter,
              oppProfile: profiles.opponent,
              difficulty,
              archetype,
              start: startKind,
              oppZoneGrid: game ? zoneGrid : undefined,
            },
      ),
    );
  const hit = () => activeOpt && cellId && apply(playYourShot(rally, activeOpt.shot, cellId));
  /** Your natural stroke on a ball (the zone game plays it for you). */
  const naturalOption = (st: RallyState) => {
    if (!st.ball) return null;
    const nat = autoShot({ hitterY: st.ball.contact.y, wing: st.ball.wing, volleying: st.ball.volleying, heightM: st.ball.incoming.heightM, footwork: st.ball.footwork });
    const opts = yourOptions(st, hintLens);
    return opts.find((o) => o.shot === nat) ?? opts[0] ?? null;
  };
  /** Placement trainer: the engine plays its natural stroke at your zone; graded and logged. */
  const zoneShot = (st: RallyState, zoneId: ZoneId) => {
    const opt = naturalOption(st);
    if (!opt) return null;
    const maps = lensMapsFor(st, opt.shot);
    const r = gradePlacement(maps, zoneById(zoneId).center, zoneGrid);
    const aimCell = zoneValues(maps[GRADING_LENS], zoneGrid).find((zv) => zv.zone.id === zoneId)!.aim;
    record(liveCategory(st), r.grade, 'placement');
    if (!replaying) setZoneLog((l) => [...l, { archetype: st.archetype, rating: r.rating, grade: r.grade }]);
    const shape = shapeText(aimCell.metrics, opt.shot, st.youProfile);
    let check: PatternCheck | null = null;
    if (pattern && st.ball) {
      const shot: PatternShot = { from: st.ball.contact, zone: zoneById(zoneId) };
      check = PATTERNS[pattern].check(shot, patternShots[patternShots.length - 1]?.shot ?? null);
      setPatternShots((ps) => [...ps, { shot, check: check! }]);
    }
    return { next: playYourShot(st, opt.shot, aimCell.cell.id, { zone: zoneLabel(zoneId) }), r, shape, check };
  };
  const hitZone = () => {
    if (!zonePick) return;
    const res = zoneShot(rally, zonePick);
    if (!res) return;
    apply(res.next);
    setLiveResult({ kind: 'placement', r: res.r, shape: res.shape, check: res.check });
  };
  /** Quick play: meet the ball where you stand and hit the tapped zone. Out of reach loses the point. */
  const meetAndHit = (zoneId: ZoneId) => {
    const met = confirmPosition(rally, recoveryPos);
    const res = met.phase === 'decide' ? zoneShot(met, zoneId) : null;
    apply(res ? res.next : met);
    if (res) setLiveResult({ kind: 'placement', r: res.r, shape: res.shape, check: res.check });
  };
  /** Selection trainer: your intent becomes a stroke and target; the make chance comes from the selection model. */
  const playIntent = (intent: Intent) => {
    if (!liveSel) return;
    const o = liveSel.odds.find((x) => x.intent === intent)!;
    const { shot: sh, cellId: cid } = intentShot(rally, intent);
    record(liveCategory(rally), liveSel.grades[intent] ?? 'avoid');
    const next = playYourShot(rally, sh, cid, { makeProb: o.makePct / 100, label: INTENT_LABEL[intent] });
    apply(next);
    setLiveResult({ kind: 'selection', sel: liveSel, pick: intent });
  };
  /** Placement / Selection trainers: recover to the best spot and play on to your next ball. */
  const carryOn = () => rally.recover && apply(confirmRecovery(rally, rally.recover.recommended));
  const serve = () => {
    if (!aim) return;
    const fresh = !replaying && rally.shots.length === 0;
    apply(serveYours(fresh ? { ...rally, youProfile: profiles.hitter, oppProfile: profiles.opponent, difficulty, archetype } : rally, aim, serveStyle));
  };
  const ready = () => apply(confirmRecovery(rally, recoveryPos));
  const setPosition = () => apply(confirmPosition(rally, recoveryPos));
  /** Show a fresh point (or a replay) and clear the per-point UI. */
  const resetTo = (p: RallyState) => {
    setPatternShots([]);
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
      // Trainers: they serve (or feed) every point, alternating courts.
      server: trainer ? 'opp' : serverFor(m),
      side: trainer ? sideForPoint(tally.won + tally.lost) : sideFor(m),
      archetype,
      start: startKind,
      oppZoneGrid: game ? zoneGrid : undefined,
    });
  const nextPoint = () => {
    const p = pointFor(match);
    setSession((s) => withPoint(s, p));
    resetTo(p);
  };
  const startMatch = () => {
    const first = firstServer === 'random' ? (Math.random() < 0.5 ? 'you' : 'opp') : firstServer;
    const m = newMatch(bestOf, first);
    const p = pointFor(m);
    // A new score and tally; footwork grades carry on for the visit.
    setSession((s) => ({ ...newSession(p, m), foot: s.foot }));
    resetTo(p);
  };
  /** Same seed, same start: the same serve or feed comes, so you can try a better choice. */
  const replay = () => {
    setSession((s) => withPoint(s, s.pointStart, true));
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
  const recRevealLive = lastRec && (rally.phase === 'position' || rally.phase === 'over') ? { ...lastRec, from: rally.opp } : null;

  // ── Point review: step through your decisions once the point is over.
  const reviewing = rally.phase === 'over' && reviewIdx !== null;
  const steps = useMemo(() => (reviewing ? reviewPoint(rally, zoneGrid) : []), [reviewing, rally, zoneGrid]);
  const step = reviewing ? (steps[Math.min(reviewIdx!, steps.length - 1)] ?? null) : null;
  useEffect(() => {
    if (!autoPlay || reviewIdx === null || !steps.length) return;
    const t = window.setTimeout(() => {
      if (reviewIdx < steps.length - 1) setReviewIdx(reviewIdx + 1);
      else setAutoPlay(false);
    }, 3200);
    return () => window.clearTimeout(t);
  }, [autoPlay, reviewIdx, steps.length]);
  const courtState: RallyState = step ? { ...rally, shots: rally.shots.slice(0, step.shotIndex + 1), you: step.you, opp: step.opp } : rally;
  const recReveal = step ? (step.recovery ?? null) : recRevealLive;
  // Zone game: the zone their ball was aimed at, on your half.
  const theirShot = step ? (step.kind === 'meet' ? rally.shots[step.shotIndex] : undefined) : rally.phase === 'position' ? lastOppShot(rally) : undefined;
  const theirZone = game && theirShot?.by === 'opp' && theirShot.shot !== 'serve' ? (nearZoneAt(theirShot.target, zoneGrid)?.id ?? null) : null;
  // Zone game: the tactical position you're hitting from, and the spot your aim stands for.
  const tacticalFrom = step ? (step.kind === 'recover' ? null : step.you) : rally.phase === 'position' ? (recoveryPos ?? rally.you) : rally.phase === 'decide' && rally.ball ? rally.ball.contact : null;
  const tactical = game && zoneTargets && tacticalFrom ? positionAt(tacticalFrom) : null;
  const aimSpot = zonePick && rally.phase === 'decide' && rally.ball ? spotTag(zoneById(zonePick), rally.ball.contact) : '';
  const servingPoint = rally.server === 'you' && rally.start === 'serve';
  const aimIn = aim && rally.phase === 'serve' ? yourServeInProb(aim, rally.side, serveStyle) : null;
  const aimType = aim ? classifyServe(aim) : null;
  const aimInfo = aim && aimIn !== null ? `${SERVE_TYPE_LABEL[aimType!]} · ${Math.round(aimIn * 100)}% in` : null;
  // Which side of their box is their backhand (from their return position).
  const theirBackhandWide =
    rally.phase === 'serve' && nearWing(rally.oppProfile, rotate(rally.opp), { x: rotate(rally.opp).x + Math.sign(rotate(rally.opp).x) * 1.2, y: rotate(rally.opp).y }) === 'backhand';
  const lastYour = youShots[youShots.length - 1];
  const lastOpp = [...rally.shots].reverse().find((s) => s.by === 'opp');

  // Phones: the main action for this phase, in a bar above the tab bar.
  const overNext = match.winner && !replaying;
  const ri = Math.min(reviewIdx ?? 0, Math.max(0, steps.length - 1));
  const bar: { note: ReactNode; label: string; onClick: () => void; disabled?: boolean; alt?: { label: string; onClick: () => void; disabled?: boolean } } | null =
    step
      ? {
          note: `${ri + 1}/${steps.length} · ${step.title}${step.decisive ? ' · turning point' : ''}`,
          label: ri < steps.length - 1 ? 'Next ▸' : 'Done',
          onClick: () => {
            setAutoPlay(false);
            if (ri < steps.length - 1) setReviewIdx(ri + 1);
            else setReviewIdx(null);
          },
          alt: { label: '◀', onClick: () => (setAutoPlay(false), setReviewIdx(Math.max(0, ri - 1))), disabled: ri === 0 },
        }
      : rally.phase === 'serve'
      ? {
          note: aim ? `${SERVE_TYPE_LABEL[aimType!]} · ${pct0(aimIn ?? 0)} in` : 'Tap the highlighted box to aim.',
          label: aim ? 'Serve ▸' : 'Aim first',
          onClick: serve,
          disabled: !aim,
        }
      : rally.phase === 'ready'
        ? { note: 'Drag or tap YOU to your ready spot.', label: 'Start point ▸', onClick: start }
        : rally.phase === 'position' && inc
          ? {
              note: preview ? (preview.reachable ? `${preview.wing === 'forehand' ? 'Forehand' : 'Backhand'} at ${preview.heightM.toFixed(1)} m` : preview.problem) : 'Tap where you meet the ball.',
              label: quick ? 'Tap a target' : preview?.reachable ? 'Play it ▸' : 'Play anyway ▸',
              onClick: setPosition,
              disabled: quick,
            }
          : rally.phase === 'decide' && zoneTargets
            ? { note: zonePick ? `Aim: ${zoneLabel(zonePick)}${aimSpot ? ` · ${aimSpot}` : ''}` : tactical ? `${tactical.label}: look for ${tactical.spots.join(', ')}` : `Tap one of the ${zoneCount} zones on their side.`, label: zonePick ? 'Hit ▸' : 'Pick a zone', onClick: hitZone, disabled: !zonePick }
            : rally.phase === 'decide' && trainer === 'selection'
              ? null
              : rally.phase === 'decide'
                ? {
                    note: selected ? targetPhrase(selected) : 'Tap a target on their half.',
                    label: selected ? 'Hit ▸' : 'Aim first',
                    onClick: hit,
                    disabled: !selected,
                  }
                : rally.phase === 'recover' && autoMeet
                  ? {
                      note: liveResult?.kind === 'placement' ? 'Zone ratings on court, details below.' : liveResult ? 'Odds for every shot below.' : 'Your ball is in play.',
                      label: 'Continue ▸',
                      onClick: carryOn,
                    }
                  : rally.phase === 'recover'
                    ? { note: quick ? 'Drag YOU and let go to recover.' : 'Drag YOU inside the blue circle.', label: quick ? 'Stay ▸' : 'Ready ▸', onClick: ready }
                    : rally.phase === 'over' && rally.result
                      ? {
                          alt: { label: 'Review', onClick: () => (setAutoPlay(false), setReviewIdx(0)) },
                          note: rally.result.winner === 'you' ? 'You win the point' : 'They win the point',
                          label: overNext && !trainer ? 'New match ▸' : 'Next point ▸',
                          onClick: overNext && !trainer ? startMatch : nextPoint,
                        }
                      : null;
  const liveGrade: DrillGrade | null = liveResult ? (liveResult.kind === 'placement' ? liveResult.r.grade : (liveResult.sel.grades[liveResult.pick] ?? 'avoid')) : null;
  const pickIntents = rally.phase === 'decide' && trainer === 'selection' && liveSel ? cardsOf(liveSel.scenario) : null;
  const shotChips = rally.phase === 'decide' && !trainer && options.length > 1 ? options : null;

  const summary: ReactNode[] = [
    <b key="vs" className="text-white">vs {ARCHETYPES[archetype].label}</b>,
    DIFFICULTY[difficulty].label,
    startKind === 'serve' ? 'Serve start' : 'Rally start',
    ...(trainer ? summaryExtra : [bestOf === 3 ? 'Best of 3' : 'One set', focus === 'footwork' ? 'Footwork only' : 'Full rally']),
  ];

  return (
    <main
      className={`grid min-h-0 flex-1 grid-cols-1 gap-3 p-3 sm:gap-4 sm:p-4 lg:grid-cols-[minmax(0,1fr)_380px] ${pickIntents || shotChips ? 'max-lg:pb-40' : bar ? 'max-lg:pb-24' : ''}`}
    >
      {/* Setup: summarised above the court, changed in a sheet. */}
      <Sheet open={setupOpen} onClose={() => setSetupOpen(false)} title={trainer ? 'Training setup' : 'Match setup'}>
        <div className="flex flex-col gap-5">
          {setupTop}
          {!trainer && (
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
          )}
          {!trainer && (
          <Section title="Match">
            <Segmented
              value={String(bestOf) as '1' | '3'}
              options={[
                { id: '1', label: 'One set' },
                { id: '3', label: 'Best of 3' },
              ]}
              onChange={(v) => setBestOf(v === '3' ? 3 : 1)}
            />
            <div className="mt-2">
              <Segmented
                label="First to serve"
                value={firstServer}
                options={[
                  { id: 'you', label: 'You' },
                  { id: 'opp', label: 'Opponent' },
                  { id: 'random', label: 'Random' },
                ]}
                onChange={setFirstServer}
              />
            </div>
            <button type="button" onClick={startMatch} className="mt-2 w-full rounded-lg border border-white/20 px-3 py-2.5 text-sm text-slate-200 hover:bg-white/10 lg:py-1.5 lg:text-xs">
              New match ({firstServer === 'you' ? 'you serve first' : firstServer === 'opp' ? 'they serve first' : 'random server'})
            </button>
            <p className="mt-1.5 text-[11px] text-slate-500">
              Points won {tally.won} – {tally.lost}. {replaying ? 'Replaying a point: it does not count.' : 'Tiebreak at 6–6.'}
            </p>
          </Section>
          )}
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
          {game && (
            <Section title="After each point">
              <Toggle checked={autoReview} onChange={setAutoReview}>
                Start the replay automatically when a point ends (otherwise tap Review)
              </Toggle>
            </Section>
          )}
          {!zoneTargets && trainer !== 'selection' && (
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
          )}
        </div>
      </Sheet>

      {/* Centre: what you're playing, then the court */}
      <section className="order-1 flex min-w-0 flex-col gap-2 lg:order-none lg:min-h-0" aria-label="Court">
        <SummaryBar lead={barLead} items={summary} onSetup={() => setSetupOpen(true)} />
        {clockOn && shotClock && (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10" role="timer" aria-label={`Shot clock: ${shotClock} seconds`}>
            <div key={rally.shots.length} className="h-full rounded-full bg-amber-300" style={{ animation: `shot-clock ${shotClock}s linear forwards` }} />
          </div>
        )}
        <div className="flex min-h-0 flex-1 items-center justify-center" style={{ '--court-chrome': `${(pickIntents || shotChips ? 250 : 200) + (barLead ? 105 : 55)}px` } as CSSProperties}>
        <PlayCourt
          state={courtState}
          display={display}
          heatmap={trainer ? null : courtHeatmap}
          selected={selected}
          recoveryPos={recoveryPos}
          showRecoveryHint={showRecHint}
          preview={preview}
          positionHint={inc && showPosHint ? posHint : null}
          review={review && showReview && !trainer && !step ? review : null}
          aim={aim}
          aimInfo={aimInfo}
          onAim={setAim}
          posReveal={step ? (step.meet ?? null) : posReveal}
          recReveal={recReveal}
          onPickCell={setCellId}
          onMoveYou={setRecoveryPos}
          zones={
            step
              ? step.zones
                ? { grid: step.zones.grid, picked: step.zones.picked, ratings: step.zones.ratings }
                : null
              : !zoneTargets
              ? null
              : rally.phase === 'decide' || (quick && rally.phase === 'position')
                ? { grid: zoneGrid, picked: rally.phase === 'decide' ? zonePick : null, ratings: null }
                : liveResult?.kind === 'placement' && (rally.phase === 'recover' || rally.phase === 'over')
                  ? { grid: liveResult.r.zones[0]?.zone.grid ?? zoneGrid, picked: liveResult.r.zone?.zone.id ?? null, ratings: liveResult.r.zones }
                  : null
          }
          onPickZone={zoneTargets && rally.phase === 'decide' ? setZonePick : undefined}
          onMeetAndHit={quick && !step && rally.phase === 'position' ? meetAndHit : undefined}
          onRecoverDrop={quick && !step ? (p) => apply(confirmRecovery(rally, p)) : undefined}
          guides={game && ctl !== 'target'}
          zoneNotes={
            step?.zones
              ? Object.fromEntries(Object.entries(step.zones.finish).filter(([, f]) => f >= 0.15).map(([id, f]) => [id, `⚡${Math.round(f * 100)}%`]))
              : undefined
          }
          theirZones={theirZone ? { grid: zoneGrid, picked: theirZone } : null}
          positions={game && zoneTargets && (tactical || step) ? { active: tactical?.id ?? null } : null}
        />
        </div>
      </section>

      {/* Right: the action for this phase */}
      <aside className="order-2 min-w-0 min-h-0 overflow-y-auto rounded-xl border border-white/10 bg-white/[0.03] p-4 lg:order-none" aria-live="polite">
        <div className="flex flex-col gap-4">
          {trainer ? (
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-slate-300">
              <span>Live rally · points won</span>
              <span className="font-mono text-sm font-semibold text-white">
                {tally.won} – {tally.lost}
              </span>
            </div>
          ) : (
            <Scoreboard match={match} server={rally.start === 'serve' ? rally.server : null} replaying={replaying} />
          )}
          <PointSteps phase={rally.phase} quick={quick} reviewing={!!step} />
          {ptip && rally.phase !== 'over' && (
            <p className={`rounded-lg border px-3 py-2 text-xs leading-snug ${ptip.who === 'opp' ? 'border-rose-400/40 bg-rose-400/[0.07] text-rose-100' : 'border-lime-300/40 bg-lime-300/[0.07] text-lime-100'}`}>
              <b className="text-white">{ptip.label}.</b> {ptip.tip.replace(/^[^:]*: /, '')}
            </p>
          )}
          {pattern && (
            <section className="rounded-lg border border-violet-300/30 bg-violet-300/[0.06] px-3 py-2 text-xs text-slate-200" aria-label="Pattern">
              <div className="flex items-center justify-between gap-2">
                <b className="text-violet-100">Pattern · {PATTERNS[pattern].label}</b>
                {patternPoints.length > 0 && (
                  <span className="font-mono text-[11px] text-slate-400" title="Average share of shots on pattern, this visit">
                    {Math.round((100 * patternPoints.reduce((a, b) => a + b, 0)) / patternPoints.length)}% · {patternPoints.length} pts
                  </span>
                )}
              </div>
              {(rally.phase === 'position' || rally.phase === 'decide') && tacticalFrom ? (
                <p className="mt-1 text-slate-100">Next: {PATTERNS[pattern].next(tacticalFrom, patternShots[patternShots.length - 1]?.shot ?? null)}</p>
              ) : (
                <p className="mt-1 text-slate-400">{PATTERNS[pattern].blurb}</p>
              )}
              {patternShots.length > 0 && (
                <p className="mt-1 text-[11px] text-slate-400">
                  This point: {patternShots.map((x) => (x.check.ok ? '✓' : '✕')).join(' ')} ({patternShots.filter((x) => x.check.ok).length}/{patternShots.length} on pattern)
                </p>
              )}
            </section>
          )}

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
              <p className="text-[11px] text-slate-500">On court: the T · Body · Wide lanes, and a dotted line 0.8 m inside the box. Aim inside it and the lines cost you nothing; closer to them, more serves miss.</p>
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
              {game && lastOpp?.zone && !inc.serve && (
                <p className="text-xs text-rose-200">
                  They aimed at your <b className="text-white">{lastOpp.zone.toLowerCase()}</b> zone (outlined on your half).
                </p>
              )}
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
              {quick && tactical && (
                <p className="rounded-md border border-sky-400/25 bg-sky-400/5 px-2 py-1.5 text-xs text-slate-300">
                  <b className="text-sky-200">{tactical.label} position</b> · {tactical.goal.toLowerCase()}. {tactical.plan}
                </p>
              )}
              {quick && (
                <p className="text-xs font-medium text-amber-200">Then tap a target zone on their side: you meet the ball where you stand and hit it there. Out of reach loses the point.</p>
              )}
              <div className="flex gap-2">
                {!coachHints && <SecondaryButton onClick={() => setShowPosHint((h) => !h)}>{showPosHint ? 'Hide hint' : 'Show hint'}</SecondaryButton>}
                {showPosHint && posHint && <SecondaryButton onClick={() => setRecoveryPos(posHint)}>Go to hint</SecondaryButton>}
                {!quick && <PrimaryButton onClick={setPosition}>{preview?.reachable ? 'Play it from here ▸' : 'Play it anyway ▸'}</PrimaryButton>}
              </div>
            </Card>
          )}

          {rally.phase === 'decide' && rally.ball && zoneTargets && autoOpt && (
            <Card step={`Placement · shot ${youShots.length + 1}`} title="Your ball — pick a zone">
              {lastOpp && (
                <p>
                  {shotName(lastOpp, rally.oppProfile)} → your {rally.ball.volleying ? `${rally.ball.wing} volley` : rally.ball.wing} at {rally.ball.incoming.heightM.toFixed(1)} m,{' '}
                  {Math.round(rally.ball.incoming.speedKmh)} km/h. You're {FOOTWORK_LABEL[rally.ball.footwork].toLowerCase()}.
                </p>
              )}
              <p className="text-xs text-slate-400">
                Your stroke: <b className="text-white">{resolveShotModel(autoOpt.shot, rally.youProfile).label}</b> (auto). Watch where they are standing.
              </p>
              {tactical && (
                <p className="rounded-md border border-sky-400/25 bg-sky-400/5 px-2 py-1.5 text-xs text-slate-300">
                  <b className="text-sky-200">{tactical.label} position</b> · {tactical.goal.toLowerCase()}. {tactical.plan}
                </p>
              )}
              {rally.archetype !== 'all-court' && <GamePlan archetype={rally.archetype} />}
              <p className={`text-xs ${zonePick ? 'text-slate-300' : 'font-medium text-amber-200'}`}>
                {zonePick ? (
                  <>
                    Aim: <b className="text-white">{zoneLabel(zonePick)}</b>
                    {aimSpot && <span className="text-amber-200"> · {aimSpot}</span>}
                  </>
                ) : (
                  `↑ Tap one of the ${zoneCount} zones on their side.`
                )}
              </p>
              <PrimaryButton onClick={hitZone} disabled={!zonePick}>
                {zonePick ? `Hit to ${zoneLabel(zonePick).toLowerCase()} ▸` : 'Pick a zone first'}
              </PrimaryButton>
            </Card>
          )}

          {rally.phase === 'decide' && rally.ball && trainer === 'selection' && liveSel && (
            <Card step={`Shot selection · shot ${youShots.length + 1}`} title="Your ball — which shot?">
              {lastOpp && <p>{shotName(lastOpp, rally.oppProfile)} is coming to you.</p>}
              <div className="grid grid-cols-3 gap-1.5">
                <Fact label="Height" value={`${rally.ball.incoming.heightM.toFixed(1)} m`} />
                <Fact label="Balance" value={FOOTWORK_LABEL[rally.ball.footwork]} />
                <Fact label="Pace" value={`${Math.round(rally.ball.incoming.speedKmh)} km/h`} />
              </div>
              <div className="hidden grid-cols-2 gap-2 lg:grid">
                {cardsOf(liveSel.scenario).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => playIntent(k)}
                    className="rounded-lg border border-white/15 bg-black/20 p-2.5 text-left hover:border-lime-300/60 hover:bg-lime-300/[0.06]"
                  >
                    <div className="text-sm font-semibold text-white">{INTENT_LABEL[k]}</div>
                    <div className="text-[11px] leading-snug text-slate-400">{INTENT_BLURB[k]}</div>
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-400 lg:hidden">Pick your shot in the bar below.</p>
            </Card>
          )}

          {rally.phase === 'decide' && rally.ball && !trainer && (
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
                    {activeOpt && <div className="mt-0.5 text-[11px] text-slate-400">Shape: {shapeText(selected.metrics, activeOpt.shot, rally.youProfile)}</div>}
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
                    Hint ({HEATMAP_MODES.find((m) => m.id === lens)?.label}{ptip?.lens ? ', big point' : ''}): {resolveShotModel(recommended.shot, rally.youProfile).label},{' '}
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

          {(rally.phase === 'recover' || rally.phase === 'over') && liveResult?.kind === 'placement' && (
            <LiveZoneResult
              r={liveResult.r}
              shape={liveResult.shape}
              check={liveResult.check}
              session={zoneLog.filter((x) => x.archetype === rally.archetype)}
              persona={ARCHETYPES[rally.archetype].short.toLowerCase()}
            />
          )}
          {(rally.phase === 'recover' || rally.phase === 'over') && liveResult?.kind === 'selection' && <LiveSelectionResult sel={liveResult.sel} pick={liveResult.pick} />}
          {(rally.phase === 'recover' || rally.phase === 'over') && lastShot?.by === 'you' && !autoMeet && !zoneTargets && (
            <ShotFeedback s={lastShot} you={rally.youProfile} review={review} showOnCourt={showReview} onShowOnCourt={setShowReview} />
          )}
          {rally.phase === 'position' && lastYour && !autoMeet && !zoneTargets && <ShotFeedback s={lastYour} you={rally.youProfile} review={null} />}

          {rally.phase === 'recover' && rally.recover && autoMeet && (
            <Card step="Rally continues" title={lastShot?.outcome === 'in' ? 'Your ball is in — they are getting to it' : 'Your ball'}>
              <p className="text-xs text-slate-400">You recover to the best spot automatically. Next decision: your next ball.</p>
              <PrimaryButton onClick={carryOn}>Continue ▸</PrimaryButton>
            </Card>
          )}

          {rally.phase === 'recover' && rally.recover && !autoMeet && (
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

          {step && (
            <PointReview
              steps={steps}
              index={Math.min(reviewIdx!, steps.length - 1)}
              onIndex={setReviewIdx}
              playing={autoPlay}
              onPlaying={setAutoPlay}
              onDone={() => {
                setReviewIdx(null);
                setAutoPlay(false);
              }}
            />
          )}
          {rally.phase === 'over' && rally.result && !step && (
            <PointRecap
              onReview={() => {
                setReviewIdx(0);
                setAutoPlay(false);
              }}
              state={rally}
              onNext={match.winner && !replaying && !trainer ? startMatch : nextPoint}
              nextLabel={match.winner && !replaying && !trainer ? 'New match ▸' : 'Next point ▸'}
              onReplay={replay}
            />
          )}

          <Timeline shots={rally.shots} />
        </div>
      </aside>

      {(bar || pickIntents) && (
        <div className="fixed inset-x-0 bottom-[calc(3.5rem+1px+env(safe-area-inset-bottom))] z-30 border-t border-white/10 bg-[var(--panel-bg,#0f1c18)]/95 px-3 py-2 backdrop-blur lg:hidden">
          {/* Tactical Rally: choose the stroke as well as the target. */}
          {shotChips && (
            <div role="radiogroup" aria-label="Shot" className="mx-auto mb-2 flex max-w-xl gap-1.5 overflow-x-auto">
              {shotChips.map((o) => {
                const on = o.shot === activeOpt?.shot;
                return (
                  <button
                    key={o.shot}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setShot(o.shot)}
                    className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium ${on ? 'border-lime-300/70 bg-lime-300/15 text-white' : 'border-white/15 text-slate-300'}`}
                  >
                    {resolveShotModel(o.shot, rally.youProfile).shortLabel}
                    {o === autoOpt && <span className="ml-1 text-[10px] text-slate-400">auto</span>}
                  </button>
                );
              })}
            </div>
          )}
          {/* Shot Selection trainer: the cards are the commit. */}
          {pickIntents && (
            <div className="mx-auto grid max-w-xl grid-cols-3 gap-1.5">
              {pickIntents.map((k) => (
                <button key={k} type="button" onClick={() => playIntent(k)} className="rounded-lg border border-white/20 bg-black/20 px-1 py-2.5 text-xs font-semibold text-white active:bg-lime-300/15">
                  {INTENT_LABEL[k].replace('Topspin ', '').replace('Compact ', '')}
                </button>
              ))}
            </div>
          )}
          {bar && (
          <div className="mx-auto flex max-w-xl items-center gap-2.5">
            {liveGrade && rally.phase !== 'decide' && !step ? (
              <StatusBadge status={DRILL_STATUS[liveGrade]} />
            ) : (
              <span className="shrink-0 rounded-md bg-black/30 px-2 py-1 font-mono text-xs font-semibold text-white" aria-label="Score">
                {trainer ? `${tally.won}–${tally.lost}` : match.winner ? (match.winner === 'you' ? 'Won' : 'Lost') : pointLabel(match)}
              </span>
            )}
            <p className="min-w-0 flex-1 text-[11.5px] leading-snug text-slate-300">{bar.note}</p>
            {bar.alt && (
              <button
                type="button"
                onClick={bar.alt.onClick}
                disabled={bar.alt.disabled}
                className="shrink-0 rounded-lg border border-white/25 px-3 py-2.5 text-sm text-slate-100 disabled:opacity-35"
              >
                {bar.alt.label}
              </button>
            )}
            <button
              type="button"
              onClick={bar.onClick}
              disabled={bar.disabled}
              className="shrink-0 rounded-lg bg-lime-300 px-4 py-2.5 text-sm font-semibold text-[var(--on-accent,#0b1411)] disabled:opacity-40"
            >
              {bar.label}
            </button>
          </div>
          )}
        </div>
      )}
    </main>
  );
}

// ── Pieces ───────────────────────────────────────────────────────────────────

/** How the ball travels, as players think of it: height over the net, spin, and any change of direction. */
function shapeText(m: CellMetrics, shot: ShotTypeId, you: PlayerProfile): string {
  const model = resolveShotModel(shot, you);
  const spin = model.spin === 'topspin' ? 'topspin' : model.spin === 'backspin' ? 'slice' : 'flat';
  const clear = `${m.netClearanceM >= 0 ? '+' : ''}${m.netClearanceM.toFixed(2)} m over the tape`;
  const turn = m.redirectDeg >= 25 ? `; changes direction ${Math.round(m.redirectDeg)}°, so more risk` : '';
  return `${m.trajectoryHeightAtNetM.toFixed(1)} m high at the net (${clear}), ${spin}${turn}`;
}

const STEPS = ['Ready', 'Meet', 'Hit', 'Recover', 'Point'] as const;

/** Where you are in the point: Ready → Meet → Hit → Recover, then the point result. */
function PointSteps({ phase, quick, reviewing }: { phase: RallyState['phase']; quick: boolean; reviewing: boolean }) {
  const at = reviewing ? 4 : phase === 'ready' || phase === 'serve' ? 0 : phase === 'position' ? 1 : phase === 'decide' ? 2 : phase === 'recover' ? 3 : 4;
  return (
    <ol className="flex items-center gap-1 text-[11px]" aria-label="Point steps">
      {STEPS.map((label, i) => {
        const on = i === at || (quick && at === 1 && i === 2);
        const done = i < at;
        return (
          <li key={label} className="flex min-w-0 flex-1 flex-col items-center gap-1" aria-current={on ? 'step' : undefined}>
            <span className={`h-1.5 w-full rounded-full ${on ? 'bg-lime-300' : done ? 'bg-lime-300/35' : 'bg-white/10'}`} />
            <span className={`truncate ${on ? 'font-semibold text-white' : done ? 'text-slate-400' : 'text-slate-500'}`}>{i === 0 && phase === 'serve' ? 'Serve' : label}</span>
          </li>
        );
      })}
    </ol>
  );
}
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

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-white/10 bg-black/20 px-2 py-1.5">
      <div className="text-[10px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className="text-xs font-semibold text-white">{value}</div>
    </div>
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

/** Rally grades on the app's one scale: Great / Good = Go, OK = Risky, Poor = Avoid; ★ marks the best available. */
function GradeBadge({ grade }: { grade: Grade; short?: boolean }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      <StatusBadge status={DRILL_STATUS[gradeToDrill(grade)]} />
      {grade === 'great' && (
        <span className="text-[11px] font-semibold text-lime-200" title="The best option available">
          ★ best
        </span>
      )}
    </span>
  );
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

function PointRecap({
  state,
  onNext,
  nextLabel,
  onReplay,
  onReview,
}: {
  state: RallyState;
  onNext: () => void;
  nextLabel: string;
  onReplay: () => void;
  onReview: () => void;
}) {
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
      <button
        type="button"
        onClick={onReview}
        className="rounded-lg border border-sky-300/50 bg-sky-300/10 px-3 py-2.5 text-sm font-semibold text-sky-100 hover:bg-sky-300/20 lg:py-1.5"
      >
        ▶ Review the point: every decision, what it cost
      </button>
      <div className="flex gap-2">
        <SecondaryButton onClick={onReplay}>↺ Play it again</SecondaryButton>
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
