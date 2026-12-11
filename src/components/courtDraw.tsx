/** Court drawing primitives shared by the sandbox court and the Play court. */
import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode, type RefObject } from 'react';
import { COURT, GRID_FOR, RUNOFF, halfWidthFor, type CourtFormat, type PlayerRole, type Vec2 } from '../engine/courtGeometry';
import type { HeatmapResult } from '../engine/heatmapCalculator';
import { colourPosition, paletteRgb, type DisplaySettings } from './heatmapColors';

export const S = 32; // SVG px per metre

/** SVG font size that grows with the court's --ts text scale (set on the <svg>), so labels stay readable when the court is drawn small. */
export const fs = (n: number) => `calc(${Math.max(n, MIN_LABEL_PX)}px * var(--ts, 1))`;
/** No court label is drawn smaller than this (before the text scale). */
export const MIN_LABEL_PX = 10.5;

/**
 * Touch: a finger that lands on a player (or anywhere, with `always`) drags it; any other swipe over the court scrolls
 * the page. Pair with `touch-manipulation` on the <svg> instead of `touch-none`.
 */
export function useTouchDragGuard(ref: RefObject<SVGSVGElement | null>, always = false) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onStart = (e: TouchEvent) => {
      if (always || (e.target instanceof Element && e.target.closest('[data-player]'))) e.preventDefault();
    };
    el.addEventListener('touchstart', onStart, { passive: false });
    return () => el.removeEventListener('touchstart', onStart);
  }, [ref, always]);
}

/** Text scale for a court drawn at its current on-screen size: 1 on a desktop-sized court, larger on a phone. */
export function useTextScale(ref: RefObject<SVGSVGElement | null>, W: number, H: number): number {
  const [ts, setTs] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return;
      const scale = Math.min(r.width / W, r.height / H);
      // Aim for ~11 px labels on phones; desktop courts keep the drawn sizes unless squeezed.
      const target = window.innerWidth < 1024 ? 1.12 : 0.8;
      setTs(Math.round(Math.min(1.8, Math.max(1, target / scale)) * 20) / 20);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, W, H]);
  return ts;
}

export interface View {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  W: number;
  H: number;
  zoomed: boolean;
  sx: (x: number) => number;
  sy: (y: number) => number;
  /** SVG user-space point → world metres. */
  world: (px: number, py: number) => Vec2;
}

/** Full view = court + run-off to the fence. Zoomed = doubles court plus a strip behind each baseline. */
export function makeView(zoomed: boolean): View {
  const margin = 0.35;
  const halfX = zoomed ? COURT.halfDoublesWidth + 1.1 : RUNOFF.halfWidth + margin;
  const halfY = zoomed ? COURT.halfLength + 3.4 : RUNOFF.halfLength + margin;
  const v = { minX: -halfX, maxX: halfX, minY: -halfY, maxY: halfY };
  return {
    ...v,
    zoomed,
    W: (v.maxX - v.minX) * S,
    H: (v.maxY - v.minY) * S,
    sx: (x) => (x - v.minX) * S,
    sy: (y) => (v.maxY - y) * S,
    world: (px, py) => ({ x: px / S + v.minX, y: v.maxY - py / S }),
  };
}

export function scoreRange(heatmap: HeatmapResult): [number, number] {
  let lo = 100;
  let hi = 0;
  for (const c of heatmap.cells) {
    lo = Math.min(lo, c.score);
    hi = Math.max(hi, c.score);
  }
  return [lo, hi];
}

const UPSAMPLE = 10;

/** Cell scores → bitmap at 10× with bilinear interpolation between cell centres (and optional banding). */
export function useHeatmapImage(heatmap: HeatmapResult | null, display: DisplaySettings): string {
  const { palette, shading, stretch } = display;
  return useMemo(() => {
    if (!heatmap) return '';
    const GRID = GRID_FOR[heatmap.input.format];
    const w = GRID.cols * UPSAMPLE;
    const h = GRID.rows * UPSAMPLE;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    const grid: number[][] = Array.from({ length: GRID.rows }, () => new Array<number>(GRID.cols).fill(0));
    for (const c of heatmap.cells) grid[c.cell.row]![c.cell.col] = c.score;
    const at = (r: number, c: number) => grid[r]![c]!;
    const range = scoreRange(heatmap);
    const img = ctx.createImageData(w, h);
    for (let py = 0; py < h; py++) {
      const v = Math.min(GRID.rows - 1, Math.max(0, GRID.rows - (py + 0.5) / UPSAMPLE - 0.5));
      const r0 = Math.floor(v);
      const r1 = Math.min(GRID.rows - 1, r0 + 1);
      const tv = v - r0;
      for (let px = 0; px < w; px++) {
        const u = Math.min(GRID.cols - 1, Math.max(0, (px + 0.5) / UPSAMPLE - 0.5));
        const c0 = Math.floor(u);
        const c1 = Math.min(GRID.cols - 1, c0 + 1);
        const tu = u - c0;
        const score = (at(r0, c0) * (1 - tu) + at(r0, c1) * tu) * (1 - tv) + (at(r1, c0) * (1 - tu) + at(r1, c1) * tu) * tv;
        const [cr, cg, cb] = paletteRgb(palette, colourPosition(score, { shading, stretch }, range));
        const i = (py * w + px) * 4;
        img.data[i] = cr;
        img.data[i + 1] = cg;
        img.data[i + 2] = cb;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL();
  }, [heatmap, palette, shading, stretch]);
}

/**
 * Heatmap image on the far half. `flip` draws it on the near half instead (e.g. the opponent's view
 * in Play mode is not shown, but the rotation is supported for symmetry).
 */
export function HeatmapImage({ v, href, format, opacity = 1 }: { v: View; href: string; format: CourtFormat; opacity?: number }) {
  if (!href) return null;
  const hw = halfWidthFor(format);
  return (
    <image
      href={href}
      x={v.sx(-hw)}
      y={v.sy(COURT.halfLength)}
      width={hw * 2 * S}
      height={COURT.halfLength * S}
      preserveAspectRatio="none"
      opacity={opacity}
      pointerEvents="none"
    />
  );
}

const LINE = '#eef3ef';
const LINE_W = 0.05 * S;

/** Surround, surface, run-off labels. Draw first. */
/** Width of one mowing stripe (m). */
const STRIPE_M = 1.6;

export function CourtSurface({ v }: { v: View }) {
  return (
    <>
      <rect x={0} y={0} width={v.W} height={v.H} rx={14} style={{ fill: 'var(--court-frame, #0b1d17)' }} />
      <rect
        x={v.sx(-RUNOFF.halfWidth)}
        y={v.sy(RUNOFF.halfLength)}
        width={RUNOFF.halfWidth * 2 * S}
        height={RUNOFF.halfLength * 2 * S}
        style={{ fill: 'var(--court-runoff, #0f2a22)', stroke: 'var(--court-stroke, #3f5f55)' }}
        strokeWidth={2}
      />
      {!v.zoomed && (
        <g style={{ fill: 'var(--court-label, #6b8a80)', fontSize: fs(10) }} fontFamily="ui-monospace, monospace" pointerEvents="none">
          <text x={v.sx(0)} y={v.sy(-COURT.halfLength - RUNOFF.behindBaseline / 2) + 4} textAnchor="middle">
            ↕ {RUNOFF.behindBaseline.toFixed(2)} m run-off
          </text>
          <text
            x={v.sx(COURT.halfDoublesWidth + RUNOFF.besideSideline / 2)}
            y={v.sy(-COURT.serviceLineDepth)}
            textAnchor="middle"
            transform={`rotate(-90 ${v.sx(COURT.halfDoublesWidth + RUNOFF.besideSideline / 2)} ${v.sy(-COURT.serviceLineDepth)})`}
          >
            ↔ {RUNOFF.besideSideline.toFixed(2)} m
          </text>
        </g>
      )}
      <rect
        x={v.sx(-COURT.halfDoublesWidth)}
        y={v.sy(COURT.halfLength)}
        width={COURT.doublesWidth * S}
        height={COURT.halfLength * 2 * S}
        style={{ fill: 'var(--court-in, #18443a)' }}
      />
      {/* Mowing stripes across the court (only themes that set --court-stripe show them). */}
      <g pointerEvents="none" style={{ fill: 'var(--court-stripe, transparent)' }}>
        {Array.from({ length: Math.ceil((RUNOFF.halfLength * 2) / STRIPE_M) }, (_, i) => i)
          .filter((i) => i % 2 === 0)
          .map((i) => (
            <rect
              key={i}
              x={v.sx(-RUNOFF.halfWidth)}
              y={v.sy(RUNOFF.halfLength - i * STRIPE_M)}
              width={RUNOFF.halfWidth * 2 * S}
              height={Math.min(STRIPE_M, RUNOFF.halfLength * 2 - i * STRIPE_M) * S}
            />
          ))}
      </g>
    </>
  );
}

/** Lines and net. Draw after the heatmap. */
export function CourtLinesAndNet({ v, format, netLabels = true }: { v: View; format: CourtFormat; netLabels?: boolean }) {
  const { sx, sy } = v;
  return (
    <>
      <g stroke={LINE} strokeWidth={LINE_W} fill="none" strokeLinecap="square" pointerEvents="none">
        <rect x={sx(-COURT.halfDoublesWidth)} y={sy(COURT.halfLength)} width={COURT.doublesWidth * S} height={COURT.halfLength * 2 * S} />
        {[-1, 1].map((k) => (
          <line key={`ss${k}`} x1={sx(k * COURT.halfSinglesWidth)} x2={sx(k * COURT.halfSinglesWidth)} y1={sy(COURT.halfLength)} y2={sy(-COURT.halfLength)} />
        ))}
        {[-1, 1].map((k) => (
          <line key={`svc${k}`} x1={sx(-COURT.halfSinglesWidth)} x2={sx(COURT.halfSinglesWidth)} y1={sy(k * COURT.serviceLineDepth)} y2={sy(k * COURT.serviceLineDepth)} />
        ))}
        <line x1={sx(0)} x2={sx(0)} y1={sy(COURT.serviceLineDepth)} y2={sy(-COURT.serviceLineDepth)} />
        {[-1, 1].map((k) => (
          <line key={`cm${k}`} x1={sx(0)} x2={sx(0)} y1={sy(k * COURT.halfLength)} y2={sy(k * (COURT.halfLength - 0.2))} />
        ))}
      </g>
      {/* Net: post to post; singles sticks hold it at 1.07 m in singles. */}
      <g pointerEvents="none">
        <line x1={sx(-COURT.netPostX)} x2={sx(COURT.netPostX)} y1={sy(0)} y2={sy(0)} stroke="#f8fafc" strokeWidth={3} />
        {[-1, 1].map((k) => (
          <rect key={`post${k}`} x={sx(k * COURT.netPostX) - 4} y={sy(0) - 4} width={8} height={8} rx={1.5} fill="#f8fafc" stroke="#0b1d17" strokeWidth={1} />
        ))}
        {format === 'singles' &&
          [-1, 1].map((k) => (
            <circle key={`stick${k}`} cx={sx(k * COURT.singlesStickX)} cy={sy(0)} r={3.2} fill="#facc15" stroke="#0b1d17" strokeWidth={1} />
          ))}
        {netLabels && (
          <g style={{ fontSize: fs(10) }} fill="#cbd5e1" fontFamily="ui-monospace, monospace">
            <text x={sx(0) + 4} y={sy(0) + 13}>0.914 m</text>
            <text x={sx(-COURT.netPostX)} y={sy(0) + 15}>
              {format === 'singles' ? '1.07 m at sticks' : '1.07 m at posts'}
            </text>
          </g>
        )}
      </g>
    </>
  );
}

export function PlayerMarker({
  v,
  role,
  p,
  label,
  fill,
  text,
  fhSign,
  draggable = true,
  ghost = false,
}: {
  v: View;
  role: PlayerRole | string;
  p: Vec2;
  label: string;
  fill: string;
  text: string;
  /** World x-direction of this player's forehand side (shows FH / BH tags). */
  fhSign?: 1 | -1;
  draggable?: boolean;
  ghost?: boolean;
}) {
  const cx = v.sx(p.x);
  const cy = v.sy(p.y);
  return (
    <g data-player={draggable ? role : undefined} style={{ cursor: draggable ? 'grab' : 'default' }} opacity={ghost ? 0.45 : 1}>
      {fhSign &&
        ([
          ['FH', fhSign],
          ['BH', -fhSign],
        ] as const).map(([t, dir]) => (
          <text
            key={t}
            x={v.sx(p.x + dir * 0.9)}
            y={cy + 3}
            textAnchor={dir > 0 ? 'start' : 'end'}
            style={{ fontSize: fs(8.5) }}
            fontWeight={700}
            fill={t === 'FH' ? '#fef08a' : '#bae6fd'}
            paintOrder="stroke"
            stroke="#0b1d17"
            strokeWidth={2.5}
            pointerEvents="none"
          >
            {t}
          </text>
        ))}
      {draggable && <circle cx={cx} cy={cy} r={0.75 * S} fill="transparent" />}
      {/* The disc grows with the text scale so its label stays legible on small screens. */}
      <g style={{ transformBox: 'fill-box', transformOrigin: 'center', transform: 'scale(var(--ts, 1))' }}>
        <circle cx={cx} cy={cy} r={0.48 * S} fill={fill} stroke="#0f2a22" strokeWidth={2.5} strokeDasharray={ghost ? '3 2' : undefined} />
        <text x={cx} y={cy + 3.5} textAnchor="middle" fontSize={label.length > 3 ? 8.5 : 10} fontWeight={700} fill={text} pointerEvents="none">
          {label}
        </text>
      </g>
    </g>
  );
}

export function AngleLabel({ x, y, text, color, size = 10.5 }: { x: number; y: number; text: ReactNode; color: string; size?: number }) {
  return (
    <text
      x={x}
      y={y + 3.5}
      textAnchor="middle"
      style={{ fontSize: fs(size) }}
      fontWeight={600}
      fontFamily="ui-monospace, monospace"
      fill={color}
      paintOrder="stroke"
      stroke="#06110d"
      strokeWidth={4.5}
      strokeLinejoin="round"
      pointerEvents="none"
    >
      {text}
    </text>
  );
}

/** Screen-space unit vector from world point a to world point b (SVG y grows downward). */
export function screenDir(a: Vec2, b: Vec2): [number, number] {
  const dx = (b.x - a.x) * S;
  const dy = -(b.y - a.y) * S;
  const len = Math.hypot(dx, dy) || 1;
  return [dx / len, dy / len];
}

/** SVG arc of radius r (px) around world point c, from direction u1 to u2 (the smaller angle). */
export function arcPath(v: View, c: Vec2, u1: [number, number], u2: [number, number], r: number): string {
  const cx = v.sx(c.x);
  const cy = v.sy(c.y);
  const cross = u1[0] * u2[1] - u1[1] * u2[0];
  const sweep = cross > 0 ? 1 : 0;
  return `M ${cx + u1[0] * r} ${cy + u1[1] * r} A ${r} ${r} 0 0 ${sweep} ${cx + u2[0] * r} ${cy + u2[1] * r}`;
}

/** Label position just outside an arc, on the bisector of the two directions. */
export function arcLabelPos(v: View, c: Vec2, u1: [number, number], u2: [number, number], r: number): [number, number] {
  let bx = u1[0] + u2[0];
  let by = u1[1] + u2[1];
  const len = Math.hypot(bx, by);
  if (len < 1e-6) [bx, by] = [-u1[1], u1[0]];
  else [bx, by] = [bx / len, by / len];
  return [v.sx(c.x) + bx * r, v.sy(c.y) + by * r];
}

/** Pointer event → world metres, via the SVG's screen CTM. */
export function pointerToWorld(svg: SVGSVGElement | null, v: View, clientX: number, clientY: number): Vec2 | null {
  const ctm = svg?.getScreenCTM();
  if (!svg || !ctm) return null;
  const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
  return v.world(pt.x, pt.y);
}

/** Pointer capture that never blocks the interaction (it can throw for synthetic or already-released pointers). */
export function capture(svg: SVGSVGElement | null, pointerId: number) {
  try {
    svg?.setPointerCapture(pointerId);
  } catch {
    /* dragging still works without capture while the pointer stays over the court */
  }
}
