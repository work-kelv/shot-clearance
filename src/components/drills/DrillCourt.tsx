/** The court for the three tactical trainers: commit on it, then see the answer drawn on it. */
import { useId, useMemo, useRef, useState, type PointerEvent } from 'react';
import { clampToBounds, type Vec2 } from '../../engine/courtGeometry';
import { POSITION_TOL, positioningAnswer, type PositioningAnswer } from '../../engine/drills/positioning';
import { incomingBadge, opponentAt, type DrillScenario } from '../../engine/drills/scenarios';
import type { TrainerId } from '../../engine/drills/tracker';
import { DEFAULT_ZONE_GRID, zoneAt, type ZoneGridId, type ZoneRating } from '../../engine/drills/zones';
import { DistanceGuides, DistanceTag, ServeLanes, SpotReadout, ZoneGrid } from '../courtAids';
import { AngleLabel, CourtLinesAndNet, CourtSurface, PlayerMarker, S, useTextScale, capture, makeView, pointerToWorld } from '../courtDraw';
import type { DisplaySettings } from '../heatmapColors';

export interface PlacementReveal {
  zones: ZoneRating[];
  recovery: Vec2;
}

interface Props {
  trainer: TrainerId;
  scenario: DrillScenario;
  display: DisplaySettings;
  pick: Vec2 | null;
  onPick: (p: Vec2) => void;
  committed: boolean;
  positioning: PositioningAnswer | null;
  placement: PlacementReveal | null;
  /** Placement: the zone grid size. */
  grid?: ZoneGridId;
}

export function DrillCourt({ trainer, scenario: s, display, pick, onPick, committed, positioning, placement, grid = DEFAULT_ZONE_GRID }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const uid = useId().replace(/:/g, '');
  const [dragging, setDragging] = useState(false);
  const v = useMemo(() => makeView(display.zoomCourt), [display.zoomCourt]);
  const ts = useTextScale(svgRef, v.W, v.H);
  const { sx, sy } = v;
  const o = s.incoming.origin;
  const interactive = !committed && trainer !== 'selection';

  const accept = (p: Vec2) => {
    if (trainer === 'positioning' && p.y < 0.5) onPick(clampToBounds(p, 'hitter'));
    if (trainer === 'placement') {
      // Placement aims at a zone: snap to its centre.
      const z = zoneAt(p, grid);
      if (z) onPick(z.center);
    }
  };
  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    if (!interactive) return;
    const p = pointerToWorld(svgRef.current, v, e.clientX, e.clientY);
    if (!p) return;
    accept(p);
    if (trainer === 'positioning') {
      setDragging(true);
      capture(svgRef.current, e.pointerId);
    }
  };
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!dragging || !interactive) return;
    const p = pointerToWorld(svgRef.current, v, e.clientX, e.clientY);
    if (p) accept(p);
  };
  const onUp = (e: PointerEvent<SVGSVGElement>) => {
    if (svgRef.current?.hasPointerCapture(e.pointerId)) svgRef.current.releasePointerCapture(e.pointerId);
    setDragging(false);
  };

  // In positioning the ball has not been hit yet; elsewhere it is on its way to you.
  const showIncoming = trainer !== 'positioning';
  const you = trainer === 'positioning' ? pick : s.contact;
  // In positioning they are still striking; otherwise show where they are when your shot arrives.
  const oppNow = opponentAt(s);
  const moved = trainer !== 'positioning' && Math.hypot(oppNow.x - o.x, oppNow.y - o.y) > 1.2;

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${v.W} ${v.H}`}
      className="h-auto w-full max-w-full max-lg:max-h-[calc(100svh-var(--court-chrome,170px))] lg:h-full lg:max-h-full lg:w-auto touch-manipulation select-none rounded-xl"
      role="application"
      aria-label={
        trainer === 'positioning'
          ? 'Court: click or drag on your half to choose where to stand.'
          : trainer === 'placement'
            ? 'Court: click a target on the far half.'
            : 'Court'
      }
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      style={{ cursor: interactive ? (trainer === 'placement' ? 'crosshair' : dragging ? 'grabbing' : 'pointer') : 'default', ['--ts' as string]: ts }}
    >
      <defs>
        <marker id={`arw${uid}`} viewBox="0 0 10 10" refX={8} refY={5} markerWidth={7} markerHeight={7} orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="rgba(253,164,175,0.75)" />
        </marker>
      </defs>
      <CourtSurface v={v} />
      <CourtLinesAndNet v={v} format="singles" netLabels={false} />
      {trainer === 'placement' && <ZoneGrid v={v} grid={grid} picked={pick ? (zoneAt(pick, grid)?.id ?? null) : null} ratings={placement?.zones ?? null} />}
      {trainer === 'positioning' && <DistanceGuides v={v} />}
      {trainer === 'positioning' && s.serveSide && <ServeLanes v={v} side={s.serveSide} far={false} />}

      {/* Positioning: their two most dangerous replies. */}
      {trainer === 'positioning' &&
        positioningThreats(s).map((t, i) => (
          <g key={i} pointerEvents="none">
            <line
              x1={sx(t.from.x)}
              y1={sy(t.from.y)}
              x2={sx(t.to.x)}
              y2={sy(t.to.y)}
              stroke="rgba(253,164,175,0.55)"
              strokeWidth={2}
              strokeDasharray="7 5"
              markerEnd={`url(#arw${uid})`}
            />
            <AngleLabel x={sx(t.to.x)} y={sy(t.to.y) + 16} color="#fecdd3" size={9.5} text={t.label} />
          </g>
        ))}

      {/* The incoming ball: flight to the bounce, then on to where you meet it. */}
      {showIncoming && (
        <g pointerEvents="none">
          {s.volley ? (
            <line x1={sx(o.x)} y1={sy(o.y)} x2={sx(s.contact.x)} y2={sy(s.contact.y)} stroke="#facc15" strokeWidth={2.5} strokeDasharray="2 5" strokeLinecap="round" />
          ) : (
            <>
              <line x1={sx(o.x)} y1={sy(o.y)} x2={sx(s.incoming.landingSpot.x)} y2={sy(s.incoming.landingSpot.y)} stroke="#facc15" strokeWidth={2.5} strokeDasharray="2 5" strokeLinecap="round" />
              <line
                x1={sx(s.incoming.landingSpot.x)}
                y1={sy(s.incoming.landingSpot.y)}
                x2={sx(s.contact.x)}
                y2={sy(s.contact.y)}
                stroke="#fb923c"
                strokeWidth={2}
                strokeDasharray="2 5"
                strokeLinecap="round"
              />
              <circle cx={sx(s.incoming.landingSpot.x)} cy={sy(s.incoming.landingSpot.y)} r={5} fill="#facc15" stroke="#0b1d17" strokeWidth={1.5} />
            </>
          )}
        </g>
      )}

      {/* Where they hit from, and (once the ball is on its way to you) where they have moved to. */}
      {moved && (
        <g pointerEvents="none">
          <PlayerMarker v={v} role="opp-hit" p={o} label="Opp" fill="#fda4af" text="#3b0a14" draggable={false} ghost />
          <line x1={sx(o.x)} y1={sy(o.y)} x2={sx(oppNow.x)} y2={sy(oppNow.y)} stroke="#fda4af" strokeWidth={2} strokeDasharray="4 4" markerEnd={`url(#arw${uid})`} />
        </g>
      )}
      <PlayerMarker v={v} role="opponent" p={moved ? oppNow : o} label="Opp" fill="#fda4af" text="#3b0a14" draggable={false} />
      <AngleLabel x={sx(o.x)} y={sy(o.y) - 26} color="#fde68a" size={10} text={incomingBadge(s)} />

      {/* Positioning answer. */}
      {positioning && (
        <g pointerEvents="none">
          <line
            x1={sx(positioning.bisector[0].x)}
            y1={sy(positioning.bisector[0].y)}
            x2={sx(positioning.bisector[1].x)}
            y2={sy(positioning.bisector[1].y)}
            stroke="#67e8f9"
            strokeWidth={1.75}
            strokeDasharray="10 6"
          />
          <line x1={sx(-4.6)} y1={sy(positioning.optimal.y)} x2={sx(4.6)} y2={sy(positioning.optimal.y)} stroke="rgba(103,232,249,0.3)" strokeWidth={1} />
          <ellipse
            cx={sx(positioning.optimal.x)}
            cy={sy(positioning.optimal.y)}
            rx={POSITION_TOL.riskyLat * S}
            ry={POSITION_TOL.riskyDepth * S}
            fill="none"
            stroke="rgba(251,179,21,0.6)"
            strokeWidth={1.25}
            strokeDasharray="4 4"
          />
          <ellipse
            cx={sx(positioning.optimal.x)}
            cy={sy(positioning.optimal.y)}
            rx={POSITION_TOL.goLat * S}
            ry={POSITION_TOL.goDepth * S}
            fill="rgba(103,232,249,0.22)"
            stroke="#67e8f9"
            strokeWidth={2}
          />
          {pick && <DistanceTag v={v} from={pick} to={positioning.optimal} />}
          <AngleLabel x={sx(positioning.optimal.x)} y={sy(positioning.optimal.y) + POSITION_TOL.riskyDepth * S + 14} color="#a5f3fc" size={10} text={`best spot · ${positioning.depth.move}`} />
        </g>
      )}

      {/* Placement answer: best targets per lens and where to recover. */}
      {placement && (
        <g pointerEvents="none">
          <line x1={sx(s.contact.x)} y1={sy(s.contact.y)} x2={sx(placement.recovery.x)} y2={sy(placement.recovery.y)} stroke="#c4b5fd" strokeWidth={1.5} strokeDasharray="5 4" />
          <path
            d={`M ${sx(placement.recovery.x)} ${sy(placement.recovery.y) - 9} l 9 9 l -9 9 l -9 -9 z`}
            fill="#a78bfa"
            stroke="#0b1d17"
            strokeWidth={1.5}
          />
          <AngleLabel x={sx(placement.recovery.x)} y={sy(placement.recovery.y) + 22} color="#ddd6fe" size={9.5} text="recover here" />
        </g>
      )}

      {you && <PlayerMarker v={v} role="hitter" p={you} label="You" fill="#bef264" text="#1a2e05" draggable={false} />}
      {trainer === 'positioning' && pick && <SpotReadout v={v} p={pick} />}
      {trainer === 'positioning' && !pick && (
        <AngleLabel x={sx(0)} y={sy(-7)} color="#e2e8f0" size={11} text="tap where you would stand" />
      )}
    </svg>
  );
}

function positioningThreats(s: DrillScenario) {
  return positioningAnswer(s).threats;
}
