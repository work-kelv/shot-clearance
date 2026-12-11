import { useMemo, useRef, useState, type PointerEvent } from 'react';
import type { BallPath, PathStage, PositionGrade, PositionPreview } from '../../engine/rally/ballPath';
import { CELL_DEPTH, CELL_WIDTH, cellIdAt, clampToBounds, type Vec2 } from '../../engine/courtGeometry';
import type { CellResult, HeatmapMode, HeatmapResult } from '../../engine/heatmapCalculator';
import { clampRecovery, type PlayShot, type RallyState, type ShotReview } from '../../engine/rally/rally';
import { SERVE_FULL_MARGIN_M, farServiceBox, serviceBox } from '../../engine/rally/serve';
import { forehandSideSign } from '../../engine/shotModels';
import { AngleLabel, CourtLinesAndNet, arcLabelPos, arcPath, screenDir, CourtSurface, HeatmapImage, PlayerMarker, S, fs, useTextScale, useTouchDragGuard, capture, makeView, pointerToWorld, useHeatmapImage, type View } from '../courtDraw';
import type { DisplaySettings } from '../heatmapColors';
import { DEFAULT_ZONE_GRID, zoneAt, type ZoneGridId, type ZoneId, type ZoneRating } from '../../engine/drills/zones';
import { DistanceGuides, DistanceTag, PositionBands, ServeLanes, SpotReadout, ZoneGrid } from '../courtAids';
import type { TacticalPosition } from '../../engine/drills/tactics';

interface Props {
  state: RallyState;
  display: DisplaySettings;
  /** Heatmap to show (hint), or null. */
  heatmap: HeatmapResult | null;
  selected: CellResult | null;
  /** Where you stand while positioning / recovering. */
  recoveryPos: Vec2;
  showRecoveryHint: boolean;
  /** 'position': what happens if you meet the ball from `recoveryPos`. */
  preview: PositionPreview | null;
  /** 'position': suggested spot, when the hint is on. */
  positionHint: Vec2 | null;
  /** After you hit: your target and the best target per lens (S · B · A). */
  review: ShotReview | null;
  /** 'serve': where you're aiming, and a short label for it. */
  aim: Vec2 | null;
  aimInfo: string | null;
  onAim: (p: Vec2) => void;
  /** After you commit: where you met the ball vs the best spot. */
  posReveal?: PositionGrade | null;
  /** After you commit: where you recovered vs the best reachable spot (on the bisector from their contact). */
  recReveal?: { chosen: Vec2; recommended: Vec2; from: Vec2 } | null;
  onPickCell: (id: string) => void;
  onMoveYou: (p: Vec2) => void;
  /** Placement trainer: aim at a target zone (and, after the shot, each zone's rating). */
  zones?: { grid: ZoneGridId; picked: ZoneId | null; ratings: ZoneRating[] | null } | null;
  onPickZone?: (z: ZoneId) => void;
  /** Quick play: a zone tapped while positioning meets the ball where you stand and hits it there. */
  onMeetAndHit?: (z: ZoneId) => void;
  /** Quick play: letting go of YOU while recovering confirms the spot. */
  onRecoverDrop?: (p: Vec2) => void;
  /** Positioning trainer: metre guides and a live readout of where you stand. */
  guides?: boolean;
  /** Second line per far-half zone (review: ⚡ chance to end the point). */
  zoneNotes?: Record<string, string>;
  /** Zone game: the zone on your half their ball was aimed at. */
  theirZones?: { grid: ZoneGridId; picked: ZoneId | null } | null;
  /** Zone game: the tactical positions on your half, with the one you're in highlighted. */
  positions?: { active: TacticalPosition | null } | null;
}

const YOU_COLOUR = '#bef264';
const OPP_COLOUR = '#e2e8f0';
export const STAGE_COLOUR: Record<PathStage, string> = { air: '#facc15', rising: '#38bdf8', peak: '#4ade80', falling: '#fb923c' };
export const LENS_LETTER: Record<HeatmapMode, string> = { 'high-percentage': 'S', 'expected-value': 'B', aggressive: 'A' };
const LENS_COLOUR: Record<HeatmapMode, string> = { 'high-percentage': '#7dd3fc', 'expected-value': '#f5f5f4', aggressive: '#fda4af' };
export const STAGE_LABEL: Record<PathStage, string> = { air: 'volley', rising: 'on the rise', peak: 'at the top', falling: 'dropping' };

export function PlayCourt({ state, display, heatmap, selected, recoveryPos, showRecoveryHint, preview, positionHint, review, aim, aimInfo, onAim, posReveal, recReveal, onPickCell, onMoveYou, zones, onPickZone, onMeetAndHit, onRecoverDrop, guides = false, zoneNotes, theirZones, positions }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState(false);
  const v = useMemo(() => makeView(display.zoomCourt), [display.zoomCourt]);
  const ts = useTextScale(svgRef, v.W, v.H);
  useTouchDragGuard(svgRef);
  const { sx, sy } = v;
  const img = useHeatmapImage(heatmap, display);
  const { phase } = state;
  const movable = phase === 'ready' || phase === 'recover' || phase === 'position';

  const lastPlaced = useRef<Vec2 | null>(null);
  const held = useRef(false);
  const place = (p: Vec2) => {
    const q = phase === 'recover' ? clampRecovery(state, p) : clampToBounds(p, 'hitter');
    lastPlaced.current = q;
    onMoveYou(q);
  };

  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    const p = pointerToWorld(svgRef.current, v, e.clientX, e.clientY);
    if (!p) return;
    if (movable && p.y < 0.5) {
      place(p);
      held.current = true;
      setDragging(true);
      capture(svgRef.current, e.pointerId);
      return;
    }
    if (phase === 'serve' && p.y > 0) {
      onAim(p);
      return;
    }
    if (phase === 'position' && p.y > 0 && onMeetAndHit) {
      const z = zoneAt(p, zones?.grid ?? DEFAULT_ZONE_GRID);
      if (z) onMeetAndHit(z.id);
      return;
    }
    if (phase === 'decide' && p.y > 0 && onPickZone) {
      const z = zoneAt(p, zones?.grid ?? DEFAULT_ZONE_GRID);
      if (z) onPickZone(z.id);
      return;
    }
    if (phase === 'decide' && p.y > 0) {
      const id = cellIdAt(p, 'singles');
      if (id) onPickCell(id);
    }
  };
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const p = pointerToWorld(svgRef.current, v, e.clientX, e.clientY);
    if (p) place(p);
  };
  const onUp = (e: PointerEvent<SVGSVGElement>) => {
    if (svgRef.current?.hasPointerCapture(e.pointerId)) svgRef.current.releasePointerCapture(e.pointerId);
    if (held.current && phase === 'recover' && onRecoverDrop && lastPlaced.current) onRecoverDrop(lastPlaced.current);
    held.current = false;
    setDragging(false);
  };

  const you = movable ? recoveryPos : state.you;
  const oppShown = phase === 'recover' && state.oppBall ? state.oppBall.contact : state.opp;
  const last = state.shots[state.shots.length - 1];
  const rec = state.recover;
  const youServe = phase === 'serve';
  const box = youServe ? farServiceBox(state.side) : serviceBox(state.side);
  const servePending = youServe || (state.server === 'opp' && phase === 'ready' && state.start === 'serve') || (phase === 'position' && state.incoming?.serve);

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${v.W} ${v.H}`}
      className="h-auto w-full max-w-full max-lg:max-h-[calc(100svh-var(--court-chrome,170px))] lg:h-full lg:max-h-full lg:w-auto touch-manipulation select-none rounded-xl"
      role="application"
      aria-label={
        phase === 'decide'
          ? 'Court: click a target on the far half.'
          : movable
            ? 'Court: drag or click on your half to position yourself.'
            : 'Court'
      }
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      style={{ cursor: phase === 'decide' || phase === 'serve' ? 'crosshair' : movable ? (dragging ? 'grabbing' : 'pointer') : 'default', ['--ts' as string]: ts }}
    >
      <CourtSurface v={v} />
      <HeatmapImage v={v} href={img} format="singles" opacity={0.92} />
      {servePending && (
        <rect
          x={sx(box.minX)}
          y={sy(box.maxY)}
          width={(box.maxX - box.minX) * S}
          height={(box.maxY - box.minY) * S}
          fill="rgba(250,204,21,0.16)"
          stroke="rgba(253,224,71,0.9)"
          strokeWidth={2}
          pointerEvents="none"
        />
      )}
      <CourtLinesAndNet v={v} format="singles" netLabels={false} />
      {servePending && <ServeLanes v={v} side={state.side} far={youServe} margin={youServe ? SERVE_FULL_MARGIN_M : 0} />}
      {zones && <ZoneGrid v={v} grid={zones.grid} picked={zones.picked} ratings={zones.ratings} notes={zoneNotes} />}
      {theirZones && <ZoneGrid v={v} grid={theirZones.grid} picked={theirZones.picked} half="near" faint />}
      {positions && <PositionBands v={v} active={positions.active} />}
      {guides && (movable || posReveal || recReveal) && <DistanceGuides v={v} />}
      {servePending && (
        <AngleLabel x={sx((box.minX + box.maxX) / 2)} y={youServe ? sy(box.minY) - 8 : sy(box.maxY) + 14} color="#fde68a" size={11} text={youServe ? `serve into their ${state.side} court` : `serve to your ${state.side} court`} />
      )}

      {/* Shots this point: older ones faint, the last one bright with the ball travelling. */}
      {state.shots.map((s, i) => (
        <ShotTrace key={i} s={s} v={v} faded={i < state.shots.length - 1} detailed={i === state.shots.length - 1} />
      ))}
      {last && <Ball key={`ball${state.shots.length}`} s={last} v={v} />}

      {review && <ReviewOverlay v={v} review={review} geometry={display.showAngles} />}

      {youServe && aim && (
        <g pointerEvents="none">
          <line x1={sx(state.you.x)} y1={sy(state.you.y)} x2={sx(aim.x)} y2={sy(aim.y)} stroke="#fde047" strokeWidth={1.8} strokeDasharray="6 4" />
          <circle cx={sx(aim.x)} cy={sy(aim.y)} r={9} fill="rgba(253,224,71,0.2)" stroke="#fde047" strokeWidth={2} />
          <line x1={sx(aim.x) - 13} y1={sy(aim.y)} x2={sx(aim.x) + 13} y2={sy(aim.y)} stroke="#fde047" strokeWidth={1.2} />
          <line x1={sx(aim.x)} y1={sy(aim.y) - 13} x2={sx(aim.x)} y2={sy(aim.y) + 13} stroke="#fde047" strokeWidth={1.2} />
          {aimInfo && <AngleLabel x={sx(aim.x)} y={sy(aim.y) + 26} color="#fef08a" size={10} text={aimInfo} />}
        </g>
      )}

      {posReveal && posReveal.grade !== 'great' && (
        <g pointerEvents="none">
          <line x1={sx(posReveal.chosen.x)} y1={sy(posReveal.chosen.y)} x2={sx(posReveal.best.x)} y2={sy(posReveal.best.y)} stroke="#7dd3fc" strokeWidth={1.4} strokeDasharray="3 3" />
          <Diamond v={v} p={posReveal.best} fill="#7dd3fc" />
          {guides && <DistanceTag v={v} from={posReveal.chosen} to={posReveal.best} color="#bae6fd" />}
          <AngleLabel x={sx(posReveal.best.x)} y={sy(posReveal.best.y) + 18} color="#bae6fd" size={9.5} text="best place to meet it" />
        </g>
      )}
      {recReveal && (
        <g pointerEvents="none">
          <line x1={sx(recReveal.from.x)} y1={sy(recReveal.from.y)} x2={sx(recReveal.recommended.x)} y2={sy(recReveal.recommended.y)} stroke="#c4b5fd" strokeWidth={1} strokeDasharray="1.5 4" opacity={0.8} />
          <line x1={sx(recReveal.chosen.x)} y1={sy(recReveal.chosen.y)} x2={sx(recReveal.recommended.x)} y2={sy(recReveal.recommended.y)} stroke="#c4b5fd" strokeWidth={1.4} />
          <Diamond v={v} p={recReveal.recommended} />
          {guides && <DistanceTag v={v} from={recReveal.chosen} to={recReveal.recommended} color="#ddd6fe" />}
          <AngleLabel x={sx(recReveal.recommended.x)} y={sy(recReveal.recommended.y) + 18} color="#ddd6fe" size={9.5} text="best recovery" />
        </g>
      )}

      {/* Positioning: your run, where you'd meet the ball, and how. */}
      {phase === 'position' && preview && (
        <g pointerEvents="none">
          <line x1={sx(state.you.x)} y1={sy(state.you.y)} x2={sx(recoveryPos.x)} y2={sy(recoveryPos.y)} stroke="#d9f99d" strokeWidth={1.2} strokeDasharray="2 3" opacity={0.7} />
          <line
            x1={sx(recoveryPos.x)}
            y1={sy(recoveryPos.y)}
            x2={sx(preview.contact.x)}
            y2={sy(preview.contact.y)}
            stroke={preview.reachable ? '#ffffff' : '#f87171'}
            strokeWidth={1.8}
          />
          <circle
            cx={sx(preview.contact.x)}
            cy={sy(preview.contact.y)}
            r={7}
            fill={preview.reachable ? STAGE_COLOUR[preview.stage] : 'none'}
            stroke={preview.reachable ? '#0b1d17' : '#f87171'}
            strokeWidth={2}
          />
          <AngleLabel
            x={sx(preview.contact.x)}
            y={sy(preview.contact.y) - 14}
            color={preview.reachable ? '#ffffff' : '#fca5a5'}
            size={10}
            text={
              preview.reachable
                ? `${preview.volleying ? 'volley' : preview.wing === 'forehand' ? 'FH' : 'BH'} · ${preview.heightM.toFixed(1)} m · ${STAGE_LABEL[preview.stage]}`
                : preview.problem
            }
          />
        </g>
      )}
      {phase === 'position' && positionHint && (
        <g pointerEvents="none">
          <Diamond v={v} p={positionHint} />
          <AngleLabel x={sx(positionHint.x)} y={sy(positionHint.y) + 18} color="#ddd6fe" size={9.5} text="suggested spot" />
        </g>
      )}

      {/* Recovery: how far you can get before they hit, and the recommended spot. */}
      {phase === 'recover' && rec && (
        <g pointerEvents="none">
          <circle cx={sx(rec.from.x)} cy={sy(rec.from.y)} r={rec.radiusM * S} fill="rgba(56,189,248,0.08)" stroke="#38bdf8" strokeWidth={1.5} strokeDasharray="5 4" />
          <AngleLabel x={sx(rec.from.x)} y={sy(rec.from.y) - rec.radiusM * S - 8} color="#7dd3fc" size={9.5} text="how far you can get before they hit" />
          {showRecoveryHint && (
            <>
              <Diamond v={v} p={rec.recommended} />
              <AngleLabel x={sx(rec.recommended.x)} y={sy(rec.recommended.y) + 18} color="#ddd6fe" size={9.5} text="best spot" />
            </>
          )}
          <line x1={sx(state.opp.x)} y1={sy(state.opp.y)} x2={sx(oppShown.x)} y2={sy(oppShown.y)} stroke={OPP_COLOUR} strokeWidth={1.2} strokeDasharray="2 3" />
        </g>
      )}

      {/* Aim */}
      {phase === 'decide' && selected && state.ball && (
        <g pointerEvents="none">
          <line x1={sx(state.ball.contact.x)} y1={sy(state.ball.contact.y)} x2={sx(selected.cell.center.x)} y2={sy(selected.cell.center.y)} stroke="#fde047" strokeWidth={2} strokeDasharray="6 4" />
          <rect x={sx(selected.cell.x0)} y={sy(selected.cell.y1)} width={CELL_WIDTH * S} height={CELL_DEPTH * S} fill="rgba(253,224,71,0.25)" stroke="#fde047" strokeWidth={2.5} />
        </g>
      )}

      {(phase === 'recover' && rec) || phase === 'position' ? (
        <PlayerMarker v={v} role="ghost" p={phase === 'recover' && rec ? rec.from : state.you} label="YOU" fill="#d9f99d" text="#14532d" draggable={false} ghost />
      ) : null}
      <PlayerMarker v={v} role="opponent" p={oppShown} label="OPP" fill={OPP_COLOUR} text="#0f172a" fhSign={forehandSideSign(state.oppProfile, true)} draggable={false} />
      <PlayerMarker v={v} role="you" p={you} label="YOU" fill="#d9f99d" text="#14532d" fhSign={forehandSideSign(state.youProfile, false)} draggable={movable} />
      {guides && (phase === 'ready' || phase === 'recover') && <SpotReadout v={v} p={you} />}
    </svg>
  );
}

function Diamond({ v, p, fill = '#c4b5fd' }: { v: View; p: Vec2; fill?: string }) {
  const x = v.sx(p.x);
  const y = v.sy(p.y);
  return <rect x={x - 6} y={y - 6} width={12} height={12} transform={`rotate(45 ${x} ${y})`} fill={fill} stroke="#0f2a22" strokeWidth={1.5} />;
}

/** Points of a path up to where it's taken (or its second bounce), in SVG coordinates. */
function pathPoints(v: View, path: BallPath, upto: number) {
  return path.points.slice(0, upto + 1).map((pt) => `${v.sx(pt.p.x).toFixed(1)},${v.sy(pt.p.y).toFixed(1)}`);
}

function ShotTrace({ s, v, faded, detailed }: { s: PlayShot; v: View; faded: boolean; detailed: boolean }) {
  const colour = s.by === 'you' ? YOU_COLOUR : OPP_COLOUR;
  const miss = s.outcome !== 'in';
  const { sx, sy } = v;
  if (s.path) return <PathTrace s={s} path={s.path} v={v} faded={faded} detailed={detailed} />;
  return (
    <g opacity={faded ? 0.28 : 1} pointerEvents="none">
      <line x1={sx(s.from.x)} y1={sy(s.from.y)} x2={sx(s.landing.x)} y2={sy(s.landing.y)} stroke={colour} strokeWidth={faded ? 1.2 : 2} strokeDasharray="6 4" />
      {miss ? (
        <MissMark v={v} p={s.landing} text={null} />
      ) : (
        <>
          <circle cx={sx(s.landing.x)} cy={sy(s.landing.y)} r={4} fill="none" stroke={colour} strokeWidth={1.8} />
          {s.continuation && (
            <line x1={sx(s.landing.x)} y1={sy(s.landing.y)} x2={sx(s.continuation.x)} y2={sy(s.continuation.y)} stroke={colour} strokeWidth={1.4} strokeDasharray="1.5 3" opacity={0.75} />
          )}
        </>
      )}
    </g>
  );
}

/** An opponent ball: air (dashed), bounce ring, then rise / top / drop coloured to the second bounce. */
function PathTrace({ s, path, v, faded, detailed }: { s: PlayShot; path: BallPath; v: View; faded: boolean; detailed: boolean }) {
  const { sx, sy } = v;
  const miss = s.outcome !== 'in';
  const air = pathPoints(v, path, path.bounceIndex).join(' ');
  const bounce = path.points[path.bounceIndex]!;
  const peak = path.points[path.peakIndex]!;
  const end = path.points[path.points.length - 1]!;
  const segs: { pts: string; stage: PathStage }[] = [];
  if (!miss) {
    for (let i = path.bounceIndex; i < path.points.length - 1; i++) {
      const a = path.points[i]!;
      const b = path.points[i + 1]!;
      segs.push({ pts: `${sx(a.p.x)},${sy(a.p.y)} ${sx(b.p.x)},${sy(b.p.y)}`, stage: b.stage });
    }
  }
  return (
    <g opacity={faded ? 0.25 : 1} pointerEvents="none">
      <polyline points={air} fill="none" stroke={s.by === 'you' ? YOU_COLOUR : OPP_COLOUR} strokeWidth={faded ? 1.2 : 2} strokeDasharray="5 4" />
      {miss ? (
        <MissMark v={v} p={s.landing} text={s.fault ? 'FAULT' : null} />
      ) : (
        <>
          {segs.map((g, i) => (
            <polyline key={i} points={g.pts} fill="none" stroke={STAGE_COLOUR[g.stage]} strokeWidth={faded ? 1.5 : 3.5} strokeLinecap="round" opacity={0.9} />
          ))}
          <circle cx={sx(bounce.p.x)} cy={sy(bounce.p.y)} r={6} fill="none" stroke="#facc15" strokeWidth={2.2} />
          <line x1={sx(end.p.x) - 4} y1={sy(end.p.y) - 4} x2={sx(end.p.x) + 4} y2={sy(end.p.y) + 4} stroke="#fb923c" strokeWidth={1.6} />
          <line x1={sx(end.p.x) - 4} y1={sy(end.p.y) + 4} x2={sx(end.p.x) + 4} y2={sy(end.p.y) - 4} stroke="#fb923c" strokeWidth={1.6} />
          {detailed && (
            <>
              <AngleLabel x={sx(bounce.p.x)} y={sy(bounce.p.y) + 17} color="#fde68a" size={9.5} text={s.shot === 'serve' ? `bounce · ${s.directionLabel}` : 'bounce'} />
              <AngleLabel x={sx(peak.p.x) + 30} y={sy(peak.p.y) + 3} color="#bbf7d0" size={9.5} text={`top ${peak.h.toFixed(1)} m`} />
              <AngleLabel x={sx(end.p.x)} y={sy(end.p.y) + 15} color="#fed7aa" size={9} text="2nd bounce" />
            </>
          )}
        </>
      )}
    </g>
  );
}

function MissMark({ v, p, text }: { v: View; p: Vec2; text: string | null }) {
  return (
    <>
      <text x={v.sx(p.x)} y={v.sy(p.y) + 4.5} textAnchor="middle" style={{ fontSize: fs(14) }} fontWeight={800} fill="#f87171">
        ✕
      </text>
      {text && <AngleLabel x={v.sx(p.x)} y={v.sy(p.y) - 12} color="#fca5a5" size={10} text={text} />}
    </>
  );
}

/** The ball travelling the last shot, at its real relative speeds (slower after the bounce). */
function Ball({ s, v }: { s: PlayShot; v: View }) {
  const { sx, sy } = v;
  if (s.path && s.outcome === 'in') {
    const pts = s.path.points;
    const xy = pts.map((pt) => [sx(pt.p.x), sy(pt.p.y)] as const);
    const cum = [0];
    for (let i = 1; i < xy.length; i++) cum.push(cum[i - 1]! + Math.hypot(xy[i]![0] - xy[i - 1]![0], xy[i]![1] - xy[i - 1]![1]));
    const total = cum[cum.length - 1]! || 1;
    const tEnd = pts[pts.length - 1]!.t || 1;
    // keyPoints must be non-decreasing; keyTimes strictly from 0 to 1.
    const keyPoints = cum.map((c) => (c / total).toFixed(4)).join(';');
    const keyTimes = pts.map((pt, i) => (i === pts.length - 1 ? '1' : (pt.t / tEnd).toFixed(4))).join(';');
    const d = `M ${xy.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L ')}`;
    return (
      <circle r={5} fill="#facc15" stroke="#0b1d17" strokeWidth={1.5} pointerEvents="none">
        <animateMotion dur={`${Math.min(2.4, tEnd * 1.4).toFixed(2)}s`} fill="freeze" path={d} keyPoints={keyPoints} keyTimes={keyTimes} calcMode="linear" />
      </circle>
    );
  }
  return (
    <circle r={5} fill="#facc15" stroke="#0b1d17" strokeWidth={1.5} pointerEvents="none">
      <animateMotion dur="0.7s" fill="freeze" path={`M ${sx(s.from.x)} ${sy(s.from.y)} L ${sx(s.landing.x)} ${sy(s.landing.y)}`} />
    </circle>
  );
}

/** After you commit: your target (outlined) and the best target per lens; with Geometry on, their reply cone. */
function ReviewOverlay({ v, review, geometry }: { v: View; review: ShotReview; geometry: boolean }) {
  const { sx, sy } = v;
  const c = review.chosen.cell;
  const m = review.chosen.metrics;
  // Lenses that agree on a cell share one marker ("S·B").
  const groups = new Map<string, { result: CellResult; letters: string[]; mode: HeatmapMode }>();
  for (const l of review.lensBests) {
    const g = groups.get(l.result.cell.id);
    if (g) g.letters.push(LENS_LETTER[l.mode]);
    else groups.set(l.result.cell.id, { result: l.result, letters: [LENS_LETTER[l.mode]], mode: l.mode });
  }
  return (
    <g pointerEvents="none">
      {geometry && (
        <g>
          <polygon
            points={[m.interceptPoint, ...m.replyExtremes].map((p) => `${sx(p.x)},${sy(p.y)}`).join(' ')}
            fill="rgba(196,181,253,0.10)"
            stroke="rgba(196,181,253,0.55)"
            strokeWidth={1}
            strokeDasharray="4 3"
          />
          <line x1={sx(m.interceptPoint.x)} y1={sy(m.interceptPoint.y)} x2={sx(m.recoverySpot.x)} y2={sy(m.recoverySpot.y)} stroke="#c4b5fd" strokeWidth={1.25} />
          {(() => {
            const u1 = screenDir(m.interceptPoint, m.replyExtremes[0]);
            const u2 = screenDir(m.interceptPoint, m.replyExtremes[1]);
            const [lx, ly] = arcLabelPos(v, m.interceptPoint, u1, u2, 2.6 * S);
            return (
              <>
                <path d={arcPath(v, m.interceptPoint, u1, u2, 1.9 * S)} fill="none" stroke="#c4b5fd" strokeWidth={1.5} />
                <AngleLabel x={lx} y={ly} color="#ddd6fe" text={`${Math.round(m.replyConeDeg)}° reply cone`} />
              </>
            );
          })()}
        </g>
      )}
      <rect x={sx(c.x0)} y={sy(c.y1)} width={CELL_WIDTH * S} height={CELL_DEPTH * S} fill="none" stroke="#fde047" strokeWidth={2.5} />
      <AngleLabel x={sx(c.center.x)} y={sy(c.y1) - 6} color="#fef08a" size={9.5} text="your target" />
      {[...groups.values()].map((g) => {
        const p = g.result.cell.center;
        const label = g.letters.join('·');
        const w = 9 + label.length * 6.5;
        return (
          <g key={g.result.cell.id}>
            <rect x={sx(p.x) - w / 2} y={sy(p.y) - 8} width={w} height={16} rx={8} fill="rgba(11,29,23,0.88)" stroke={LENS_COLOUR[g.mode]} strokeWidth={1.5} />
            <text x={sx(p.x)} y={sy(p.y) + 3.8} textAnchor="middle" style={{ fontSize: fs(10.5) }} fontWeight={800} fill={LENS_COLOUR[g.mode]}>
              {label}
            </text>
          </g>
        );
      })}
    </g>
  );
}
