import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  CELL_DEPTH,
  CELL_WIDTH,
  GRID_FOR,
  cellIdAt,
  clampToBounds,
  distance,
  halfWidthFor,
  COURT,
  type CourtFormat,
  type PlayerRole,
  type Vec2,
} from '../engine/courtGeometry';
import type { CellResult, HeatmapMode, HeatmapResult } from '../engine/heatmapCalculator';
import { forehandSideSign } from '../engine/shotModels';
import {
  AngleLabel,
  CourtLinesAndNet,
  CourtSurface,
  HeatmapImage,
  PlayerMarker,
  S,
  arcLabelPos,
  arcPath,
  makeView,
  pointerToWorld,
  capture,
  scoreRange,
  screenDir,
  useHeatmapImage,
  useTextScale,
  useTouchDragGuard,
  fs,
} from './courtDraw';
import { STATUS_STYLE, colourPosition, isLight, paletteRgb, type DisplaySettings } from './heatmapColors';

export { scoreRange };

export interface LensBest {
  mode: HeatmapMode;
  letter: string;
  label: string;
  result: CellResult;
}

interface Props {
  heatmap: HeatmapResult;
  format: CourtFormat;
  players: Record<PlayerRole, Vec2>;
  activeCell: CellResult;
  selectedId: string | null;
  display: DisplaySettings;
  lensBests: LensBest[];
  mode: HeatmapMode;
  onMovePlayer: (role: PlayerRole, p: Vec2) => void;
  onSelectCell: (id: string | null) => void;
}

const LENS_COLOUR: Record<HeatmapMode, string> = {
  'high-percentage': '#7dd3fc',
  'expected-value': '#f5f5f4',
  aggressive: '#fda4af',
};

export function CourtView({ heatmap, format, players, activeCell, selectedId, display, lensBests, mode, onMovePlayer, onSelectCell }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState<PlayerRole | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const v = useMemo(() => makeView(display.zoomCourt), [display.zoomCourt]);
  const ts = useTextScale(svgRef, v.W, v.H);
  useTouchDragGuard(svgRef);
  const { sx, sy } = v;
  const heatmapImage = useHeatmapImage(heatmap, display);
  const { showGrid, showShotPath, showAngles, showScores } = display;
  const range = scoreRange(heatmap);
  const GRID = GRID_FOR[format];
  const hw = halfWidthFor(format);
  const hitter = players.hitter;
  const { hitterProfile, opponentProfiles } = heatmap.input;
  const oppFh = (i: number) => forehandSideSign(opponentProfiles[i] ?? opponentProfiles[0]!, true);
  const opponentRoles: PlayerRole[] = format === 'singles' ? ['opponent'] : ['opponent', 'opponent2'];
  const nearestOpponent = (p: Vec2): PlayerRole =>
    opponentRoles.reduce((a, b) => (distance(players[b], p) < distance(players[a], p) ? b : a));

  useEffect(() => {
    if (!dragging) return;
    document.body.style.cursor = 'grabbing';
    return () => {
      document.body.style.cursor = '';
    };
  }, [dragging]);

  const toWorld = (e: PointerEvent<SVGSVGElement>) => pointerToWorld(svgRef.current, v, e.clientX, e.clientY);

  const startDrag = (role: PlayerRole, e: PointerEvent<SVGSVGElement>, p: Vec2) => {
    onMovePlayer(role, clampToBounds(p, role));
    setDragging(role);
    capture(svgRef.current, e.pointerId);
    setHoverId(null);
  };

  const handlePointerDown = (e: PointerEvent<SVGSVGElement>) => {
    const p = toWorld(e);
    if (!p) return;
    const role = (e.target as Element).closest('[data-player]')?.getAttribute('data-player') as PlayerRole | null;
    if (role) {
      setDragging(role);
      capture(svgRef.current, e.pointerId);
      return;
    }
    if (p.y < 0) return startDrag('hitter', e, p);
    if (e.shiftKey) return startDrag(nearestOpponent(p), e, p);
    const id = cellIdAt(p, format);
    onSelectCell(id && id === selectedId ? null : id);
  };

  const handlePointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const p = toWorld(e);
    if (!p) return;
    if (dragging) {
      onMovePlayer(dragging, clampToBounds(p, dragging));
      return;
    }
    setHoverId(cellIdAt(p, format));
  };

  const endDrag = (e: PointerEvent<SVGSVGElement>) => {
    if (dragging && svgRef.current?.hasPointerCapture(e.pointerId)) svgRef.current.releasePointerCapture(e.pointerId);
    setDragging(null);
  };

  const handleKeyDown = (e: KeyboardEvent<SVGSVGElement>) => {
    const moves: Record<string, [number, number]> = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (e.key === 'Escape') return onSelectCell(null);
    const mv = moves[e.key];
    if (!mv) return;
    e.preventDefault();
    const { row, col } = activeCell.cell;
    const r = Math.min(GRID.rows - 1, Math.max(0, row + mv[0]));
    const c = Math.min(GRID.cols - 1, Math.max(0, col + mv[1]));
    onSelectCell(`r${r}c${c}`);
  };

  const m = activeCell.metrics;
  const target = activeCell.cell.center;
  const interceptor = players[opponentRoles[m.interceptBy] ?? 'opponent'];
  const hovered = hoverId && !dragging ? heatmap.byId.get(hoverId) : undefined;

  // Group lens markers that share a cell.
  const lensGroups = new Map<string, LensBest[]>();
  for (const lb of lensBests) lensGroups.set(lb.result.cell.id, [...(lensGroups.get(lb.result.cell.id) ?? []), lb]);

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${v.W} ${v.H}`}
      className="h-auto w-full max-w-full max-lg:max-h-[calc(100svh-var(--court-chrome,170px))] lg:h-full lg:max-h-full lg:w-auto touch-manipulation select-none rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
      role="application"
      aria-label="Tennis court. Drag the players; click the far half to pin a target. Arrow keys move the pinned target."
      tabIndex={0}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerLeave={() => !dragging && setHoverId(null)}
      onKeyDown={handleKeyDown}
      style={{ cursor: dragging ? 'grabbing' : 'crosshair', ['--ts' as string]: ts }}
    >
      <CourtSurface v={v} />
      <HeatmapImage v={v} href={heatmapImage} format={format} />

      {showGrid && (
        <g stroke="rgba(255,255,255,0.12)" strokeWidth={0.6} pointerEvents="none">
          {Array.from({ length: GRID.cols - 1 }, (_, i) => {
            const x = sx(-hw + (i + 1) * CELL_WIDTH);
            return <line key={`v${i}`} x1={x} x2={x} y1={sy(COURT.halfLength)} y2={sy(0)} />;
          })}
          {Array.from({ length: GRID.rows - 1 }, (_, i) => {
            const y = sy((i + 1) * CELL_DEPTH);
            return <line key={`h${i}`} x1={sx(-hw)} x2={sx(hw)} y1={y} y2={y} />;
          })}
        </g>
      )}

      {showScores && (
        <g fontSize={7.5} fontFamily="ui-monospace, monospace" textAnchor="middle" pointerEvents="none">
          {heatmap.cells.map((c) => {
            const rgb = paletteRgb(display.palette, colourPosition(c.score, display, range));
            return (
              <text key={c.cell.id} x={sx(c.cell.center.x)} y={sy(c.cell.center.y) + 2.6} fill={isLight(rgb) ? 'rgba(0,0,0,0.78)' : 'rgba(255,255,255,0.85)'}>
                {c.score}
              </text>
            );
          })}
        </g>
      )}

      <CourtLinesAndNet v={v} format={format} netLabels={showAngles} />

      {/* Reply cone + recovery bisector */}
      {showAngles && (
        <g pointerEvents="none">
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

      {/* Shot path, their interception, and where you recover */}
      {showShotPath && (
        <g pointerEvents="none">
          <line x1={sx(hitter.x)} y1={sy(hitter.y)} x2={sx(target.x)} y2={sy(target.y)} stroke="#fde047" strokeWidth={1.75} strokeDasharray="6 4" />
          <line x1={sx(interceptor.x)} y1={sy(interceptor.y)} x2={sx(m.interceptPoint.x)} y2={sy(m.interceptPoint.y)} stroke="#e2e8f0" strokeWidth={1.25} strokeDasharray="2 3" />
          <circle cx={sx(m.interceptPoint.x)} cy={sy(m.interceptPoint.y)} r={4.5} fill="none" stroke="#e2e8f0" strokeWidth={1.5} />
          <circle cx={sx(m.netCrossing.x)} cy={sy(m.netCrossing.y)} r={4} fill="#fde047" stroke="#0f2a22" strokeWidth={1.5} />
          <AngleLabel x={sx(m.netCrossing.x) + 26} y={sy(m.netCrossing.y) - 9} color="#fef9c3" text={`+${m.netClearanceM.toFixed(2)} m`} />
          {/* Recovery spot */}
          <line x1={sx(hitter.x)} y1={sy(hitter.y)} x2={sx(m.recoverySpot.x)} y2={sy(m.recoverySpot.y)} stroke="#c4b5fd" strokeWidth={1.25} strokeDasharray="2 3" />
          <rect
            x={sx(m.recoverySpot.x) - 5}
            y={sy(m.recoverySpot.y) - 5}
            width={10}
            height={10}
            transform={`rotate(45 ${sx(m.recoverySpot.x)} ${sy(m.recoverySpot.y)})`}
            fill="#c4b5fd"
            stroke="#0f2a22"
            strokeWidth={1.5}
          />
          <AngleLabel x={sx(m.recoverySpot.x)} y={sy(m.recoverySpot.y) + 16} color="#ddd6fe" size={9.5} text="recover" />
        </g>
      )}

      {/* Lens best targets: S(afe) · B(alanced) · A(ttack) */}
      {[...lensGroups.values()].map((group) => {
        const c = group[0]!.result.cell;
        const isCurrent = group.some((g) => g.mode === mode);
        const label = group.map((g) => g.letter).join('·');
        const w = 9 + label.length * 6.5;
        return (
          <g key={c.id} pointerEvents="none">
            <rect
              x={sx(c.center.x) - w / 2}
              y={sy(c.center.y) - 8}
              width={w}
              height={16}
              rx={8}
              fill={isCurrent ? '#ffffff' : 'rgba(11,29,23,0.85)'}
              stroke={isCurrent ? '#0b1d17' : LENS_COLOUR[group[0]!.mode]}
              strokeWidth={1.5}
            />
            <text x={sx(c.center.x)} y={sy(c.center.y) + 3.8} textAnchor="middle" style={{ fontSize: fs(10.5) }} fontWeight={800} fill={isCurrent ? '#0b1d17' : LENS_COLOUR[group[0]!.mode]}>
              {label}
            </text>
          </g>
        );
      })}

      {/* Inspected (pinned or best) cell */}
      <rect
        x={sx(activeCell.cell.x0)}
        y={sy(activeCell.cell.y1)}
        width={CELL_WIDTH * S}
        height={CELL_DEPTH * S}
        fill="none"
        stroke="#fde047"
        strokeWidth={2.5}
        strokeDasharray={selectedId ? undefined : '4 3'}
        pointerEvents="none"
      />

      {/* Shot angles at the hitter */}
      {showAngles && (
        <g pointerEvents="none">
          <line x1={sx(hitter.x)} y1={sy(hitter.y)} x2={sx(m.incomingFrom.x)} y2={sy(m.incomingFrom.y)} stroke="rgba(148,163,184,0.55)" strokeWidth={1.25} strokeDasharray="1 4" strokeLinecap="round" />
          <line x1={sx(hitter.x)} y1={sy(hitter.y)} x2={sx(hitter.x)} y2={sy(hitter.y) - 3.2 * S} stroke="rgba(255,255,255,0.4)" strokeWidth={1} />
          {(() => {
            const out = screenDir(hitter, target);
            const axis: [number, number] = [0, -1];
            const inc = screenDir(hitter, m.incomingFrom);
            const [ax, ay] = arcLabelPos(v, hitter, axis, out, 2.15 * S);
            const [rx, ry] = arcLabelPos(v, hitter, inc, out, 4.05 * S);
            const side = m.shotAngleDeg > 0.5 ? ' R' : m.shotAngleDeg < -0.5 ? ' L' : '';
            return (
              <>
                <path d={arcPath(v, hitter, axis, out, 1.5 * S)} fill="none" stroke="#fde047" strokeWidth={1.5} />
                <AngleLabel x={ax} y={ay} color="#fef08a" text={`${Math.abs(m.shotAngleDeg).toFixed(1)}°${side}`} />
                <path d={arcPath(v, hitter, inc, out, 3.3 * S)} fill="none" stroke="#fb923c" strokeWidth={1.5} />
                <AngleLabel x={rx} y={ry} color="#fdba74" text={`Δ ${Math.round(m.redirectDeg)}°`} />
              </>
            );
          })()}
        </g>
      )}

      {/* Players */}
      {format === 'doubles' ? (
        <>
          <PlayerMarker v={v} role="opponent" p={players.opponent} label="OPP 1" fill="#e2e8f0" text="#0f172a" fhSign={oppFh(0)} />
          <PlayerMarker v={v} role="opponent2" p={players.opponent2} label="OPP 2" fill="#e2e8f0" text="#0f172a" fhSign={oppFh(1)} />
          <PlayerMarker v={v} role="partner" p={players.partner} label="PTR" fill="#a7f3d0" text="#064e3b" />
        </>
      ) : (
        <PlayerMarker v={v} role="opponent" p={players.opponent} label="OPP" fill="#e2e8f0" text="#0f172a" fhSign={oppFh(0)} />
      )}
      <PlayerMarker v={v} role="hitter" p={hitter} label="YOU" fill="#d9f99d" text="#14532d" fhSign={forehandSideSign(hitterProfile, false)} />

      {/* Hover tooltip */}
      {hovered && <HoverTip v={v} result={hovered} />}
    </svg>
  );
}

function HoverTip({ v, result }: { v: ReturnType<typeof makeView>; result: CellResult }) {
  const st = STATUS_STYLE[result.status];
  const c = result.cell.center;
  const w = 132;
  const h = 38;
  let x = v.sx(c.x) + 14;
  if (x + w > v.W - 4) x = v.sx(c.x) - 14 - w;
  const y = Math.max(4, v.sy(c.y) - h - 6);
  return (
    <g pointerEvents="none">
      <rect x={v.sx(result.cell.x0)} y={v.sy(result.cell.y1)} width={CELL_WIDTH * S} height={CELL_DEPTH * S} fill="none" stroke="#fff" strokeWidth={1.5} />
      <rect x={x} y={y} width={w} height={h} rx={6} fill="rgba(8,20,16,0.94)" stroke="rgba(255,255,255,0.25)" />
      <circle cx={x + 12} cy={y + 13} r={6} fill={st.color} />
      <text x={x + 12} y={y + 16} textAnchor="middle" fontSize={8} fontWeight={800} fill={st.text}>
        {st.icon}
      </text>
      <text x={x + 23} y={y + 16.5} fontSize={11} fontWeight={700} fill="#fff">
        {st.label} · {result.score}
      </text>
      <text x={x + 9} y={y + 30} fontSize={9.5} fill="#cbd5e1">
        {result.metrics.directionLabel} · {Math.round(result.metrics.makeProb * 100)}% in · click to pin
      </text>
    </g>
  );
}
