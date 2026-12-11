/**
 * Return of Serve Positioning: a top-down court with a server-position selector, the three serve
 * lines into the box (weighted by how likely each is from there), and a 3×3 grid of returner spots.
 * Hover or focus a spot to preview it, click to keep it; the card explains the position and how it
 * matches up against the current server position. Deuce court, mirrored for the ad court.
 *
 * Self-contained: the copy and geometry live in engine/returnGuide.ts, styling is Tailwind plus the
 * site's court colour variables (with fallbacks), so it can be dropped into any page.
 */
import { useState, type KeyboardEvent } from 'react';
import { COURT, type Vec2 } from '../engine/courtGeometry';
import {
  DEPTH_LABEL,
  DEPTH_M,
  DEPTH_ORDER,
  DEPTH_STYLE,
  FIT_LABEL,
  LANE_LABEL,
  LANE_ORDER,
  RETURNS,
  SERVE_LABEL,
  SERVER_LABEL,
  SERVER_ORDER,
  SERVER_PHRASE,
  SERVERS,
  SOURCES,
  matchupFit,
  matchupTip,
  returnById,
  returnName,
  returnerAt,
  serveLines,
  serverAt,
  targetBox,
  type CourtSide,
  type Fit,
  type ReturnId,
  type ServeKind,
  type ServerPos,
} from '../engine/returnGuide';
import { Segmented } from './ui';

const S = 22; // px per metre
const L = COURT.halfLength;
const HW = COURT.halfSinglesWidth;
const HD = COURT.halfDoublesWidth;
const SL = COURT.serviceLineDepth;
const X0 = -7.4;
const X1 = 7.4;
const Y_TOP = L + 2.4;
const Y_BOT = -(L + 6.8);
const W = (X1 - X0) * S;
const H = (Y_TOP - Y_BOT) * S;
const sx = (x: number) => (x - X0) * S;
const sy = (y: number) => (Y_TOP - y) * S;

const SERVE_COLOUR: Record<ServeKind, string> = { wide: '#fbbf24', body: '#fb7185', t: '#38bdf8' };
const FIT_COLOUR: Record<Fit, { bg: string; text: string }> = {
  strong: { bg: '#0aac23', text: '#ffffff' },
  workable: { bg: '#fbb315', text: '#0b0b0b' },
  risky: { bg: '#dc3c3d', text: '#ffffff' },
};

export function ReturnGuide() {
  const [server, setServer] = useState<ServerPos>('middle');
  const [side, setSide] = useState<CourtSide>('deuce');
  const [picked, setPicked] = useState<ReturnId>('near-center');
  const [hover, setHover] = useState<ReturnId | null>(null);
  const shown = returnById(hover ?? picked);
  const you = returnerAt(shown, side);
  const lines = serveLines(server, side, you);
  const srv = serverAt(server, side);
  const box = targetBox(side);
  const fit = matchupFit(shown, server);
  const mix = SERVERS[server].mix;
  const likely = (Object.keys(mix) as ServeKind[]).sort((a, b) => mix[b] - mix[a]);
  const strong = RETURNS.filter((r) => matchupFit(r, server) === 'strong');

  const keyPick = (id: ReturnId) => (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setPicked(id);
    }
  };

  return (
    <main className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_420px] lg:overflow-hidden">
      {/* Court and controls */}
      <section className="flex min-h-0 min-w-0 flex-col gap-3" aria-label="Return of serve court">
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_180px]">
          <Segmented size="md" label="Server position" value={server} options={SERVER_ORDER.map((id) => ({ id, label: SERVER_LABEL[id] }))} onChange={setServer} />
          <Segmented
            size="md"
            label="Court"
            value={side}
            options={[
              { id: 'deuce', label: 'Deuce' },
              { id: 'ad', label: 'Ad' },
            ]}
            onChange={setSide}
          />
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-auto max-h-[62svh] w-full max-w-[460px] select-none rounded-xl lg:h-full lg:max-h-[calc(100svh-220px)] lg:w-auto"
            role="group"
            aria-label={`Top-down court: server ${SERVER_PHRASE[server]}, ${side} court, returner ${returnName(shown)}`}
          >
            <rect x={0} y={0} width={W} height={H} rx={14} style={{ fill: 'var(--court-runoff, #0f2a22)' }} />
            <rect x={sx(-HD)} y={sy(L)} width={2 * HD * S} height={2 * L * S} style={{ fill: 'var(--court-in, #18443a)' }} />
            {/* Return area behind the baseline */}
            <rect x={sx(-HD)} y={sy(-L)} width={2 * HD * S} height={6.2 * S} fill="rgba(255,255,255,0.04)" />
            <text x={sx(0)} y={sy(-(L + 6.3))} textAnchor="middle" style={{ fill: 'var(--court-label, #cbd5e1)', fontSize: 11 }}>
              Space behind the returner’s baseline
            </text>
            {/* Target box */}
            <rect
              x={sx(box.x0)}
              y={sy(box.y1)}
              width={(box.x1 - box.x0) * S}
              height={(box.y1 - box.y0) * S}
              fill="rgba(253,224,71,0.14)"
              stroke="rgba(253,224,71,0.85)"
              strokeWidth={2}
            />
            <CourtLines />
            <text x={sx(0)} y={sy(L + 1.6)} textAnchor="middle" style={{ fill: 'var(--court-label, #cbd5e1)', fontSize: 11 }}>
              Server’s baseline
            </text>
            <text x={sx(-HD - 0.25)} y={sy(0) - 5} textAnchor="end" style={{ fill: 'var(--court-label, #cbd5e1)', fontSize: 10 }}>
              Net
            </text>

            {/* Depth rows */}
            {DEPTH_ORDER.map((d) => {
              const y = returnerAt({ depth: d, lane: 'center' }, side).y;
              return (
                <text key={d} x={side === 'deuce' ? sx(-HD + 0.15) : sx(HD - 0.15)} y={sy(y) + 4} textAnchor={side === 'deuce' ? 'start' : 'end'} style={{ fill: 'var(--court-label, #cbd5e1)', fontSize: 10.5 }}>
                  {d === 'inside' ? 'Inside' : d === 'near' ? 'Near' : 'Deep'} · {DEPTH_M[d] < 0 ? `${-DEPTH_M[d]} m in` : `${DEPTH_M[d]} m back`}
                </text>
              );
            })}

            {/* Serve lines, weighted by how likely each is */}
            {lines.map((l) => (
              <g key={l.kind} pointerEvents="none">
                <line x1={sx(l.bounce.x)} y1={sy(l.bounce.y)} x2={sx(l.after.x)} y2={sy(l.after.y)} stroke={SERVE_COLOUR[l.kind]} strokeWidth={2} strokeDasharray="5 5" opacity={0.55} />
                <line
                  x1={sx(l.from.x)}
                  y1={sy(l.from.y)}
                  x2={sx(l.bounce.x)}
                  y2={sy(l.bounce.y)}
                  stroke={SERVE_COLOUR[l.kind]}
                  strokeWidth={1.5 + l.share * 9}
                  strokeLinecap="round"
                  opacity={0.35 + l.share}
                />
                <circle cx={sx(l.bounce.x)} cy={sy(l.bounce.y)} r={5} fill="none" stroke={SERVE_COLOUR[l.kind]} strokeWidth={2.5} />
                <Label at={{ x: l.bounce.x, y: l.kind === 'body' ? l.bounce.y + 0.75 : l.bounce.y - 1.0 }} colour={SERVE_COLOUR[l.kind]} text={`${SERVE_LABEL[l.kind]} ${Math.round(l.share * 100)}%`} />
              </g>
            ))}

            {/* Server */}
            <g aria-hidden>
              <circle cx={sx(srv.x)} cy={sy(srv.y)} r={0.5 * S} fill="#e2e8f0" stroke="#0f2a22" strokeWidth={2.5} />
              <text x={sx(srv.x)} y={sy(srv.y) + 4} textAnchor="middle" fontWeight={800} fill="#0f172a" style={{ fontSize: 11 }}>
                S
              </text>
            </g>

            {/* Returner spots */}
            {RETURNS.map((r) => {
              const p = returnerAt(r, side);
              const on = r.id === shown.id;
              const best = matchupFit(r, server) === 'strong';
              return (
                <g
                  key={r.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${returnName(r)}, ${DEPTH_STYLE[r.depth]}${best ? ', strong fit for this server' : ''}`}
                  aria-pressed={r.id === picked}
                  onClick={() => setPicked(r.id)}
                  onKeyDown={keyPick(r.id)}
                  onMouseEnter={() => setHover(r.id)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(r.id)}
                  onBlur={() => setHover(null)}
                  className="cursor-pointer outline-none [&:focus-visible>circle:last-of-type]:stroke-sky-300"
                >
                  <circle cx={sx(p.x)} cy={sy(p.y)} r={0.95 * S} fill="transparent" />
                  {best && <circle cx={sx(p.x)} cy={sy(p.y)} r={0.72 * S} fill="none" stroke="#bef264" strokeWidth={2} strokeDasharray="4 3" />}
                  <circle cx={sx(p.x)} cy={sy(p.y)} r={(on ? 0.55 : 0.4) * S} fill={on ? '#d9f99d' : 'rgba(226,232,240,0.85)'} stroke={on ? '#0f2a22' : '#334155'} strokeWidth={on ? 3 : 2} />
                </g>
              );
            })}
            <text x={sx(you.x)} y={sy(you.y) + 4} textAnchor="middle" fontWeight={800} fill="#0f2a22" style={{ fontSize: 10 }} pointerEvents="none">
              R
            </text>
          </svg>
        </div>
        <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-slate-300" aria-label="Legend">
          {(['wide', 'body', 't'] as ServeKind[]).map((k) => (
            <li key={k} className="flex items-center gap-1.5">
              <span className="h-1 w-5 rounded-full" style={{ background: SERVE_COLOUR[k] }} />
              {SERVE_LABEL[k]} serve
            </li>
          ))}
          <li className="flex items-center gap-1.5">
            <span className="size-3 rounded-full border-2 border-dashed border-lime-300" />
            Strong fit vs this server
          </li>
        </ul>
      </section>

      {/* Info panel */}
      <aside className="flex min-h-0 min-w-0 flex-col gap-3 lg:overflow-y-auto" aria-live="polite">
        <section className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Server: {SERVER_LABEL[server]}</h2>
          <p className="mt-1.5 text-sm leading-snug text-slate-200">{SERVERS[server].tendency}</p>
          <ul className="mt-2.5 flex flex-col gap-1.5" aria-label="Likely serves">
            {likely.map((k) => (
              <li key={k} className="text-xs">
                <div className="flex justify-between text-slate-300">
                  <span>{SERVE_LABEL[k]}</span>
                  <span className="font-mono">{Math.round(mix[k] * 100)}%</span>
                </div>
                <div className="mt-0.5 h-1.5 rounded-full bg-white/10">
                  <div className="h-1.5 rounded-full" style={{ width: `${mix[k] * 100}%`, background: SERVE_COLOUR[k] }} />
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-slate-500">Illustrative tendencies from the serve angles, not player data. Real splits vary by player; see the sources below.</p>
        </section>

        <section className="flex flex-col gap-3 rounded-xl border border-lime-300/25 bg-lime-300/[0.04] p-4 text-sm text-slate-200">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-lime-200/90">
              {hover && hover !== picked ? 'Preview' : 'Return position'} · {DEPTH_LABEL[shown.depth]}
            </div>
            <h2 className="mt-1 text-lg font-semibold text-white">{returnName(shown)}</h2>
            <p className="text-xs text-slate-400">{DEPTH_STYLE[shown.depth]}</p>
          </div>
          <Block title="Key advantages" tone="text-lime-200">
            {shown.advantages}
          </Block>
          <Block title="Trade-offs and risks" tone="text-rose-200">
            {shown.risks}
          </Block>
          <div className="rounded-lg border border-white/10 bg-black/20 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">vs a server {SERVER_PHRASE[server]}</span>
              <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide" style={{ background: FIT_COLOUR[fit].bg, color: FIT_COLOUR[fit].text }}>
                {FIT_LABEL[fit]}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-300">
              Most likely: {likely.slice(0, 2).map((k) => `${SERVE_LABEL[k]} (${Math.round(mix[k] * 100)}%)`).join(', ')}. Typical: {SERVERS[server].likely.join('; ')}.
            </p>
            <p className="mt-1.5 text-xs text-slate-200">{matchupTip(shown, server)}</p>
            <p className="mt-1.5 text-[11px] text-slate-400">
              <b className="text-slate-300">When it works:</b> {shown.vs}
            </p>
          </div>
          <div>
            <div className="mb-1.5 text-[11px] text-slate-400">Strong fits vs this server</div>
            <div className="flex flex-wrap gap-1.5">
              {strong.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setPicked(r.id)}
                  className={`rounded-full border px-2.5 py-1 text-xs ${r.id === picked ? 'border-lime-300/70 bg-lime-300/15 text-white' : 'border-white/15 text-slate-300 hover:bg-white/5'}`}
                >
                  {returnName(r)}
                </button>
              ))}
            </div>
          </div>
        </section>

        <PositionGrid picked={picked} onPick={setPicked} server={server} />

        <details className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-xs text-slate-300">
          <summary className="cursor-pointer text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Sources ({SOURCES.length})</summary>
          <ul className="mt-2 flex flex-col gap-2">
            {SOURCES.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="font-medium text-sky-300 underline-offset-2 hover:underline">
                  {s.label}
                </a>
                <div className="text-[11px] text-slate-400">{s.supports}</div>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-slate-500">Player names describe a return style; depths and serve mixes are approximate.</p>
        </details>
      </aside>
    </main>
  );
}

/** The 9 positions as a table: a second way to pick, and readable without the court. */
function PositionGrid({ picked, onPick, server }: { picked: ReturnId; onPick: (id: ReturnId) => void; server: ServerPos }) {
  return (
    <section className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">All 9 positions (deuce court columns)</h2>
      <table className="w-full table-fixed border-separate border-spacing-1 text-[11px]">
        <thead>
          <tr>
            <th className="w-[26%]" />
            {LANE_ORDER.map((l) => (
              <th key={l} className="font-medium text-slate-400">
                {LANE_LABEL[l].replace(' Bias', '')}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {DEPTH_ORDER.map((d) => (
            <tr key={d}>
              <th className="text-left font-medium text-slate-400">{DEPTH_LABEL[d]}</th>
              {LANE_ORDER.map((l) => {
                const id = `${d}-${l}` as ReturnId;
                const f = matchupFit(returnById(id), server);
                return (
                  <td key={l}>
                    <button
                      type="button"
                      onClick={() => onPick(id)}
                      aria-pressed={id === picked}
                      aria-label={`${returnName(returnById(id))}: ${FIT_LABEL[f]}`}
                      className={`w-full rounded-md border px-1 py-1.5 font-semibold ${id === picked ? 'border-white/70' : 'border-transparent'}`}
                      style={{ background: FIT_COLOUR[f].bg, color: FIT_COLOUR[f].text, opacity: id === picked ? 1 : 0.8 }}
                    >
                      {f === 'strong' ? 'Strong' : f === 'workable' ? 'OK' : 'Risky'}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Block({ title, tone, children }: { title: string; tone: string; children: string }) {
  return (
    <div>
      <div className={`text-xs font-semibold ${tone}`}>{title}</div>
      <p className="mt-0.5 text-sm leading-snug text-slate-200">{children}</p>
    </div>
  );
}

function Label({ at, colour, text }: { at: Vec2; colour: string; text: string }) {
  return (
    <text x={sx(at.x)} y={sy(at.y)} textAnchor="middle" fontWeight={700} fill={colour} paintOrder="stroke" stroke="#06110d" strokeWidth={4} strokeLinejoin="round" style={{ fontSize: 11 }}>
      {text}
    </text>
  );
}

function CourtLines() {
  const line = { stroke: '#eef3ef', strokeWidth: 2, fill: 'none' } as const;
  return (
    <g pointerEvents="none">
      <rect x={sx(-HD)} y={sy(L)} width={2 * HD * S} height={2 * L * S} {...line} />
      <line x1={sx(-HW)} y1={sy(L)} x2={sx(-HW)} y2={sy(-L)} {...line} />
      <line x1={sx(HW)} y1={sy(L)} x2={sx(HW)} y2={sy(-L)} {...line} />
      <line x1={sx(-HW)} y1={sy(SL)} x2={sx(HW)} y2={sy(SL)} {...line} />
      <line x1={sx(-HW)} y1={sy(-SL)} x2={sx(HW)} y2={sy(-SL)} {...line} />
      <line x1={sx(0)} y1={sy(SL)} x2={sx(0)} y2={sy(-SL)} {...line} />
      <line x1={sx(0)} y1={sy(L)} x2={sx(0)} y2={sy(L - 0.2)} {...line} />
      <line x1={sx(0)} y1={sy(-L)} x2={sx(0)} y2={sy(-L + 0.2)} {...line} />
      <line x1={sx(-HD - 0.9)} y1={sy(0)} x2={sx(HD + 0.9)} y2={sy(0)} stroke="#f8fafc" strokeWidth={3.5} />
    </g>
  );
}
