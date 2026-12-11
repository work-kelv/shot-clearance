/** Training overlays: target zones, serve lanes, metre guides on your half, and labelled distances. */
import { COURT, type Vec2 } from '../engine/courtGeometry';
import { DEFAULT_ZONE_GRID, bestZone, zoneFont, zoneLabel, zonesFor, type ZoneGridId, type ZoneId, type ZoneRating } from '../engine/drills/zones';
import { SERVE_LANE_EDGES, type ServeSide } from '../engine/rally/serve';
import { POSITIONS, type TacticalPosition } from '../engine/drills/tactics';
import type { DrillGrade } from '../engine/drills/scenarios';
import { AngleLabel, S, fs, type View } from './courtDraw';

export const GRADE_FILL: Record<DrillGrade, string> = { go: '#0aac23', risky: '#fbb315', avoid: '#dc3c3d' };

/**
 * The target zones on their half. Before you commit: outlines, the zone under your aim highlighted.
 * After: each zone filled by its grade with its 0–100 rating, your zone outlined, the best zone starred.
 */
export function ZoneGrid({
  v,
  grid = DEFAULT_ZONE_GRID,
  picked,
  ratings,
  labels = false,
  half = 'far',
  notes,
  faint = false,
}: {
  v: View;
  grid?: ZoneGridId;
  picked?: ZoneId | null;
  ratings?: ZoneRating[] | null;
  labels?: boolean;
  /** 'near': the same grid mirrored onto your half (their targets). */
  half?: 'far' | 'near';
  /** A second line per zone (e.g. its chance to end the point). */
  notes?: Record<string, string>;
  /** Lighter outlines, for context. */
  faint?: boolean;
}) {
  const { sx, sy } = v;
  const best = ratings?.length ? bestZone(ratings) : undefined;
  const size = zoneFont(grid);
  return (
    <g pointerEvents="none">
      {zonesFor(grid).map((z) => {
        const r = ratings?.find((q) => q.zone.id === z.id);
        const mine = z.id === picked;
        const x = sx(z.x0);
        const y = sy(half === 'near' ? -z.y0 : z.y1);
        const w = (z.x1 - z.x0) * S;
        const h = (z.y1 - z.y0) * S;
        // Thin zones (the 7-spot side channels) carry their text rotated along the channel.
        const thin = z.x1 - z.x0 < 1.2;
        const cx = x + w / 2;
        const cy = y + h / 2;
        // A point `along` the zone's long axis from its centre, `dy` down the text line (rotated frame on thin zones).
        const at = (along: number, dy: number) => (thin ? { x: cx + along, y: cy + dy } : { x: cx, y: cy + along + dy });
        return (
          <g key={z.id}>
            <rect
              x={x + 1.5}
              y={y + 1.5}
              width={w - 3}
              height={h - 3}
              rx={4}
              fill={r ? GRADE_FILL[r.grade] : mine ? (half === 'near' ? 'rgba(253,164,175,0.22)' : 'rgba(253,224,71,0.22)') : faint ? 'none' : 'rgba(255,255,255,0.04)'}
              fillOpacity={r ? (mine ? 0.62 : 0.42) : 1}
              stroke={mine ? (half === 'near' ? '#fda4af' : '#fde047') : faint ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.45)'}
              strokeWidth={mine ? 3 : 1}
              strokeDasharray={mine || r ? undefined : '6 5'}
            />
            <g transform={thin ? `rotate(-90 ${cx} ${cy})` : undefined}>
              {r && (
                <text
                  {...at(notes?.[z.id] ? (thin ? -h * 0.2 : -7) : 0, 5)}
                  textAnchor="middle"
                  fontWeight={800}
                  fill="#fff"
                  paintOrder="stroke"
                  stroke="#0b1d17"
                  strokeWidth={3}
                  style={{ fontSize: fs(thin ? size - 3 : size) }}
                >
                  {best?.zone.id === z.id ? `★${size >= 14 && !thin ? ' ' : ''}${r.rating}` : r.rating}
                </text>
              )}
              {notes?.[z.id] && (
                <text
                  {...at(r ? (thin ? h * 0.22 : h / 2 - 8) : 0, 4)}
                  textAnchor="middle"
                  fontWeight={700}
                  fill="#fde68a"
                  paintOrder="stroke"
                  stroke="#0b1d17"
                  strokeWidth={2.5}
                  style={{ fontSize: fs(9.5) }}
                >
                  {notes[z.id]}
                </text>
              )}
              {!r && !labels && !notes?.[z.id] && z.short && (
                <g fontWeight={700} textAnchor="middle" paintOrder="stroke" stroke="#0b1d17" strokeWidth={z.spot ? 2 : 0}>
                  {z.spot && (
                    <text {...at(thin ? -h * 0.3 : -5, 4)} fill={half === 'near' ? 'rgba(253,164,175,0.85)' : 'rgba(253,230,138,0.9)'} fontWeight={800} style={{ fontSize: fs(12) }}>
                      {z.spot}
                    </text>
                  )}
                  <text
                    {...at(z.spot ? (thin ? h * 0.1 : 6) : 0, 4)}
                    fill={half === 'near' ? 'rgba(253,164,175,0.5)' : 'rgba(255,255,255,0.5)'}
                    strokeWidth={0}
                    style={{ fontSize: fs(thin ? 7 : z.spot ? 8 : 9), letterSpacing: '0.04em' }}
                  >
                    {z.short.toUpperCase()}
                  </text>
                </g>
              )}
            </g>
            {!r && labels && (
              <text x={x + w / 2} y={y + h / 2 + 4} textAnchor="middle" fill="rgba(255,255,255,0.55)" style={{ fontSize: fs(9) }} fontFamily="ui-monospace, monospace">
                {zoneLabel(z).toLowerCase()}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}

/**
 * The five tactical positions on your half (where you hit FROM): ticks and names in the right-hand
 * runoff, the band you are in tinted across the court.
 */
export function PositionBands({ v, active }: { v: View; active?: TacticalPosition | null }) {
  const { sx, sy } = v;
  const xs = COURT.halfDoublesWidth;
  return (
    <g pointerEvents="none">
      {POSITIONS.map((p) => {
        const top = -p.from;
        const bottom = Math.max(-p.to, v.minY + 0.3);
        if (bottom >= top) return null;
        const on = p.id === active;
        const mid = (top + bottom) / 2;
        return (
          <g key={p.id}>
            {on && <rect x={sx(-xs)} y={sy(top)} width={2 * xs * S} height={(top - bottom) * S} fill="rgba(186,230,253,0.07)" />}
            {p.from > 0 && <line x1={sx(xs) + 2} x2={sx(xs) + 2 + 1.3 * S} y1={sy(top)} y2={sy(top)} stroke="rgba(186,230,253,0.45)" strokeWidth={1} strokeDasharray="3 3" />}
            {on && <line x1={sx(xs) + 3} x2={sx(xs) + 3} y1={sy(top)} y2={sy(bottom)} stroke="#7dd3fc" strokeWidth={3} strokeLinecap="round" />}
            <text
              x={sx(xs) + 8}
              y={sy(mid) + 3}
              fill={on ? '#e0f2fe' : 'rgba(186,230,253,0.55)'}
              fontWeight={on ? 800 : 600}
              paintOrder="stroke"
              stroke="#0b1d17"
              strokeWidth={on ? 2.5 : 0}
              style={{ fontSize: fs(8.5), letterSpacing: '0.05em' }}
            >
              {p.label.toUpperCase()}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/**
 * Metre guides on your half: dashed lines 1–3 m behind and 1 m inside your baseline, ticks every metre
 * along it, so a spot can be read as "2 m back, 1 m right".
 */
export function DistanceGuides({ v }: { v: View }) {
  const { sx, sy } = v;
  const B = COURT.halfLength;
  const rows: [number, string][] = [
    [-(B - 1), '1 m in'],
    [-(B + 1), '1 m'],
    [-(B + 2), '2 m'],
    [-(B + 3), '3 m'],
  ];
  const xMin = -COURT.halfDoublesWidth;
  const xMax = COURT.halfDoublesWidth;
  return (
    <g pointerEvents="none">
      {rows
        .filter(([y]) => y >= v.minY + 0.2)
        .map(([y, label]) => (
          <g key={label}>
            <line x1={sx(xMin)} x2={sx(xMax)} y1={sy(y)} y2={sy(y)} stroke="rgba(255,255,255,0.32)" strokeWidth={1} strokeDasharray="3 5" />
            <text x={sx(xMin) + 3} y={sy(y) - 3} textAnchor="start" fill="rgba(255,255,255,0.75)" style={{ fontSize: fs(8.5) }} fontFamily="ui-monospace, monospace">
              {label}
            </text>
          </g>
        ))}
      {Array.from({ length: Math.floor(COURT.halfDoublesWidth) * 2 + 1 }, (_, i) => i - Math.floor(COURT.halfDoublesWidth)).map((x) => (
        <line key={x} x1={sx(x)} x2={sx(x)} y1={sy(-B) - 5} y2={sy(-B) + 5} stroke="rgba(255,255,255,0.6)" strokeWidth={x === 0 ? 2 : 1} />
      ))}
    </g>
  );
}

/** A labelled distance between two points ("1.3 m"). */
export function DistanceTag({ v, from, to, color = '#e2e8f0' }: { v: View; from: Vec2; to: Vec2; color?: string }) {
  const d = Math.hypot(to.x - from.x, to.y - from.y);
  if (d < 0.15) return null;
  const { sx, sy } = v;
  return (
    <g pointerEvents="none">
      <line x1={sx(from.x)} y1={sy(from.y)} x2={sx(to.x)} y2={sy(to.y)} stroke={color} strokeWidth={1.5} strokeDasharray="3 3" />
      <AngleLabel x={(sx(from.x) + sx(to.x)) / 2 + 14} y={(sy(from.y) + sy(to.y)) / 2} color={color} size={10.5} text={`${d.toFixed(1)} m`} />
    </g>
  );
}

/** Live readout under a player: "0.8 m back · 1.5 m R" relative to your baseline centre mark. */
export function SpotReadout({ v, p }: { v: View; p: Vec2 }) {
  const back = Math.abs(p.y) - COURT.halfLength;
  const depth = Math.abs(back) < 0.15 ? 'on baseline' : back > 0 ? `${back.toFixed(1)} m back` : `${(-back).toFixed(1)} m in`;
  const side = Math.abs(p.x) < 0.15 ? 'centre' : `${Math.abs(p.x).toFixed(1)} m ${p.x > 0 ? 'R' : 'L'}`;
  return <AngleLabel x={v.sx(p.x)} y={v.sy(p.y) + 0.48 * S + 16} color="#fef9c3" size={10} text={`${depth} · ${side}`} />;
}

/**
 * Serve lanes in a service box: Wide · Body · T bands (the same split that names your serve), labelled
 * at the back of the box. `margin`: a dashed rectangle inset by the distance at which a serve keeps its
 * full chance of going in, so you can see how much the lines are costing you.
 */
export function ServeLanes({ v, side, far, margin = 0 }: { v: View; side: ServeSide; far: boolean; margin?: number }) {
  const { sx, sy } = v;
  // World x-sign of the box: near deuce box is +x; their deuce box (far) is −x.
  const s = (side === 'deuce' ? 1 : -1) * (far ? -1 : 1);
  const yNet = 0;
  const ySvc = far ? COURT.serviceLineDepth : -COURT.serviceLineDepth;
  const [tEdge, wideEdge] = SERVE_LANE_EDGES;
  const outer = COURT.halfSinglesWidth;
  const lanes: { label: string; a: number; b: number; tint: string }[] = [
    { label: 'T', a: 0, b: tEdge, tint: 'rgba(56,189,248,0.10)' },
    { label: 'Body', a: tEdge, b: wideEdge, tint: 'rgba(250,204,21,0.07)' },
    { label: 'Wide', a: wideEdge, b: outer, tint: 'rgba(244,114,182,0.10)' },
  ];
  const top = Math.max(yNet, ySvc);
  // Labels just inside the service line, clear of the net-side captions.
  // Labels just inside the service line, clear of the net-side captions.
  const labelY = (_i: number) => (far ? sy(COURT.serviceLineDepth - 0.75) : sy(-(COURT.serviceLineDepth - 0.75)) + 4);
  return (
    <g pointerEvents="none">
      {lanes.map((l, i) => {
        const x0 = Math.min(s * l.a, s * l.b);
        const x1 = Math.max(s * l.a, s * l.b);
        return (
          <g key={l.label}>
            <rect x={sx(x0)} y={sy(top)} width={(x1 - x0) * S} height={COURT.serviceLineDepth * S} fill={l.tint} />
            <text
              x={sx((x0 + x1) / 2)}
              y={labelY(i)}
              textAnchor="middle"
              fontWeight={700}
              fill="rgba(255,255,255,0.9)"
              paintOrder="stroke"
              stroke="#0b1d17"
              strokeWidth={2.5}
              style={{ fontSize: fs(10.5) }}
            >
              {l.label}
            </text>
          </g>
        );
      })}
      {[tEdge, wideEdge].map((e) => (
        <line key={e} x1={sx(s * e)} x2={sx(s * e)} y1={sy(yNet)} y2={sy(ySvc)} stroke="rgba(255,255,255,0.55)" strokeWidth={1.2} strokeDasharray="5 4" />
      ))}
      {margin > 0 && far && (
        <>
          <rect
            x={sx(Math.min(0, s * outer)) + margin * S}
            y={sy(top) + margin * S}
            width={(outer - 2 * margin) * S}
            height={(COURT.serviceLineDepth - 2 * margin - 0.4) * S}
            fill="none"
            stroke="#fde68a"
            strokeWidth={1}
            strokeDasharray="2 4"
            opacity={0.8}
          />
        </>
      )}
    </g>
  );
}
