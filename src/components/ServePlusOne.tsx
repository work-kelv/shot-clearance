/**
 * Serve + 1 encyclopedia: a searchable library of serve + first-groundstroke patterns. Pick one to
 * see it drawn on a top-down court in order: the serve (yellow), the expected return (blue zone)
 * and the "+1" (lime). Deuce / ad court and right / left-handed opponent toggles redraw it.
 *
 * Copy, sources and geometry live in engine/servePlusOne.ts.
 */
import { useMemo, useState, type ReactNode } from "react";
import { COURT, type Vec2 } from "../engine/courtGeometry";
import {
  GOAL_LABEL,
  GOAL_ORDER,
  PATTERNS,
  SOURCE_ORDER,
  SOURCES,
  TARGET_LABEL,
  TARGET_ORDER,
  diagram,
  filterPatterns,
  patternById,
  type Court,
  type Goal,
  type Hand,
  type PatternId,
  type ServeTarget,
} from "../engine/servePlusOne";
import { Segmented } from "./ui";

const S = 20; // px per metre
const L = COURT.halfLength;
const HW = COURT.halfSinglesWidth;
const HD = COURT.halfDoublesWidth;
const SL = COURT.serviceLineDepth;
const X0 = -7.6;
const X1 = 7.6;
const Y_TOP = L + 2.8;
const Y_BOT = -(L + 2.0);
const W = (X1 - X0) * S;
const H = (Y_TOP - Y_BOT) * S;
const sx = (x: number) => (x - X0) * S;
const sy = (y: number) => (Y_TOP - y) * S;

export const STEP_COLOUR = {
  serve: "#fbbf24",
  ret: "#f472b6",
  plus: "#bef264",
} as const;

export function ServePlusOne() {
  const [q, setQ] = useState("");
  const [target, setTarget] = useState<ServeTarget | "all">("all");
  const [goal, setGoal] = useState<Goal | "all">("all");
  const [court, setCourt] = useState<Court>("deuce");
  const [hand, setHand] = useState<Hand>("right");
  const [picked, setPicked] = useState<PatternId>("big-v");
  const [replay, setReplay] = useState(0);
  const list = useMemo(
    () => filterPatterns(q, target, goal),
    [q, target, goal],
  );
  const p = patternById(picked);
  const d = diagram(p, court, hand);
  const pick = (id: PatternId) => {
    setPicked(id);
    setReplay((n) => n + 1);
  };

  return (
    <main className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-3 sm:p-4 lg:grid-cols-[280px_minmax(0,1fr)_380px] lg:overflow-hidden">
      {/* Library */}
      <section
        className="flex min-h-0 min-w-0 flex-col gap-3"
        aria-label="Pattern library"
      >
        <label className="block">
          <span className="mb-1 block text-[11px] text-slate-400">
            Search patterns
          </span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="e.g. kick, net, backhand"
            className="w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-300 focus:outline-none"
          />
        </label>
        <ChipRow
          label="Serve target"
          value={target}
          onChange={setTarget}
          options={[
            ["all", "All"],
            ...TARGET_ORDER.map((t) => [t, TARGET_LABEL[t]] as const),
          ]}
        />
        <ChipRow
          label="Goal"
          value={goal}
          onChange={setGoal}
          options={[
            ["all", "All"],
            ...GOAL_ORDER.map((g) => [g, GOAL_LABEL[g]] as const),
          ]}
        />
        <ul
          className="-mx-1 flex min-h-0 gap-2 overflow-x-auto px-1 pb-1 lg:flex-col lg:overflow-y-auto lg:overflow-x-visible"
          aria-label={`${list.length} patterns`}
        >
          {list.map((x) => (
            <li key={x.id} className="w-60 shrink-0 lg:w-auto">
              <button
                type="button"
                onClick={() => pick(x.id)}
                aria-pressed={x.id === picked}
                className={`h-full w-full rounded-xl border p-3 text-left ${x.id === picked ? "border-lime-300/70 bg-lime-300/[0.08]" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]"}`}
              >
                <div className="text-sm font-semibold text-white">{x.name}</div>
                <div className="mt-0.5 text-xs leading-snug text-slate-400">
                  {x.summary}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {x.targets.map((t) => (
                    <Tag key={t}>{TARGET_LABEL[t]}</Tag>
                  ))}
                  {x.goals.map((g) => (
                    <Tag key={g} tone="goal">
                      {GOAL_LABEL[g]}
                    </Tag>
                  ))}
                </div>
              </button>
            </li>
          ))}
          {!list.length && (
            <li className="rounded-xl border border-dashed border-white/15 p-3 text-sm text-slate-400">
              No pattern matches.{" "}
              <button
                type="button"
                className="text-sky-300 underline"
                onClick={() => {
                  setQ("");
                  setTarget("all");
                  setGoal("all");
                }}
              >
                Clear filters
              </button>
            </li>
          )}
        </ul>
      </section>

      {/* Court */}
      <section
        className="flex min-h-0 min-w-0 flex-col gap-3"
        aria-label="Pattern diagram"
      >
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
          <Segmented
            size="md"
            label="Court"
            value={court}
            options={[
              { id: "deuce", label: "Deuce" },
              { id: "ad", label: "Ad" },
            ]}
            onChange={(c) => {
              setCourt(c);
              setReplay((n) => n + 1);
            }}
          />
          <Segmented
            size="md"
            label="Opponent"
            value={hand}
            options={[
              {
                id: "right",
                label: "Right-handed",
                title: "Right-handed opponent",
              },
              { id: "left", label: "Lefty", title: "Left-handed opponent" },
            ]}
            onChange={(h) => {
              setHand(h);
              setReplay((n) => n + 1);
            }}
          />
          <button
            type="button"
            onClick={() => setReplay((n) => n + 1)}
            className="rounded-lg border border-white/15 px-3 py-2 text-sm text-slate-200 hover:bg-white/10"
            aria-label="Replay the animation"
          >
            ↻ Replay
          </button>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-auto max-h-[62svh] w-full max-w-[440px] select-none rounded-xl lg:h-full lg:max-h-[calc(100svh-230px)] lg:w-auto"
            role="img"
            aria-label={`${p.name}, ${court} court, ${hand}-handed opponent: ${TARGET_LABEL[d.serve]} serve, return toward the server’s ${Math.abs(d.returnZone.c.x) < 1 ? "middle" : d.returnZone.c.x > 0 ? "right" : "left"}, +1 to the returner’s ${d.plusOneSide}.`}
          >
            <defs>
              {(Object.keys(STEP_COLOUR) as (keyof typeof STEP_COLOUR)[]).map(
                (k) => (
                  <marker
                    key={k}
                    id={`sp1-head-${k}`}
                    viewBox="0 0 10 10"
                    refX="7"
                    refY="5"
                    markerWidth="5"
                    markerHeight="5"
                    orient="auto-start-reverse"
                  >
                    <path d="M0 0 L10 5 L0 10 z" fill={STEP_COLOUR[k]} />
                  </marker>
                ),
              )}
            </defs>
            <rect
              x={0}
              y={0}
              width={W}
              height={H}
              rx={14}
              style={{ fill: "var(--court-runoff, #0f2a22)" }}
            />
            <rect
              x={sx(-HD)}
              y={sy(L)}
              width={2 * HD * S}
              height={2 * L * S}
              style={{ fill: "var(--court-in, #18443a)" }}
            />
            {/* Target box */}
            <rect
              x={sx(court === "deuce" ? -HW : 0)}
              y={sy(SL)}
              width={HW * S}
              height={SL * S}
              fill="rgba(253,224,71,0.08)"
            />
            <CourtLines />
            <text
              x={sx(0)}
              y={sy(L + 2.2)}
              textAnchor="middle"
              style={{ fill: "var(--court-label, #cbd5e1)", fontSize: 11 }}
            >
              Returner ({hand === "right" ? "RH" : "LH"}): backhand on the{" "}
              {hand === "right" ? "right" : "left"} of this view
            </text>
            <text
              x={sx(0)}
              y={sy(-(L + 1.5))}
              textAnchor="middle"
              style={{ fill: "var(--court-label, #cbd5e1)", fontSize: 11 }}
            >
              You serve from here
            </text>

            <g key={`${picked}-${court}-${hand}-${replay}`}>
              {/* Where the returner started, and their run to the ball */}
              <circle
                cx={sx(d.returnerStart.x)}
                cy={sy(d.returnerStart.y)}
                r={0.4 * S}
                fill="none"
                stroke="#d9f99d"
                strokeWidth={1.5}
                strokeDasharray="3 3"
                opacity={0.7}
              />
              <line
                x1={sx(d.returnerStart.x)}
                y1={sy(d.returnerStart.y)}
                x2={sx(d.returnerContact.x)}
                y2={sy(d.returnerContact.y)}
                stroke="#d9f99d"
                strokeWidth={1.5}
                strokeDasharray="2 4"
                opacity={0.8}
                className="sp1-fade"
                style={{ animationDelay: "0.6s" }}
              />
              {/* 1. Serve */}
              <Arrow
                pts={[d.server, d.bounce, d.returnerContact]}
                colour={STEP_COLOUR.serve}
                head="serve"
                delay={0}
              />
              <circle
                cx={sx(d.bounce.x)}
                cy={sy(d.bounce.y)}
                r={5}
                fill="none"
                stroke={STEP_COLOUR.serve}
                strokeWidth={2.5}
                className="sp1-fade"
                style={{ animationDelay: "0.5s" }}
              />
              {/* 2. Return */}
              <ellipse
                cx={sx(d.returnZone.c.x)}
                cy={sy(d.returnZone.c.y)}
                rx={d.returnZone.rx * S}
                ry={d.returnZone.ry * S}
                fill="rgba(244,114,182,0.2)"
                stroke={STEP_COLOUR.ret}
                strokeWidth={2}
                strokeDasharray="5 4"
                className="sp1-fade"
                style={{ animationDelay: "0.9s" }}
              />
              <Arrow
                pts={[d.returnerContact, d.returnZone.c]}
                colour={STEP_COLOUR.ret}
                head="ret"
                delay={0.9}
                dashed
              />
              {/* 3. +1 */}
              <Arrow
                pts={[d.returnZone.c, d.plusOne]}
                colour={STEP_COLOUR.plus}
                head="plus"
                delay={1.8}
                wide
              />
              <circle
                cx={sx(d.plusOne.x)}
                cy={sy(d.plusOne.y)}
                r={0.55 * S}
                fill="rgba(190,242,100,0.22)"
                stroke={STEP_COLOUR.plus}
                strokeWidth={2}
                className="sp1-fade"
                style={{ animationDelay: "2.4s" }}
              />
              {d.returnerRecovery && (
                <g className="sp1-fade" style={{ animationDelay: "1.4s" }}>
                  <line
                    x1={sx(d.returnerContact.x)}
                    y1={sy(d.returnerContact.y)}
                    x2={sx(d.returnerRecovery.x)}
                    y2={sy(d.returnerRecovery.y)}
                    stroke="#e2e8f0"
                    strokeWidth={1.5}
                    strokeDasharray="2 4"
                    markerEnd="url(#sp1-head-ret)"
                  />
                  <Label
                    at={{
                      x:
                        d.returnerRecovery.x +
                        (d.returnerContact.x < 0 ? 2 : -2),
                      y: d.returnerRecovery.y - 0.15,
                    }}
                    colour="#e2e8f0"
                    text="recovering"
                  />
                </g>
              )}
              {d.serverNet && (
                <g className="sp1-fade" style={{ animationDelay: "2.4s" }}>
                  <line
                    x1={sx(d.returnZone.c.x)}
                    y1={sy(d.returnZone.c.y)}
                    x2={sx(d.serverNet.x)}
                    y2={sy(d.serverNet.y)}
                    stroke="#e2e8f0"
                    strokeWidth={1.5}
                    strokeDasharray="2 4"
                  />
                  <Player at={d.serverNet} letter="V" fill="#e2e8f0" />
                  <Label
                    at={{ x: d.serverNet.x, y: d.serverNet.y + 1.0 }}
                    colour="#e2e8f0"
                    text="close the net"
                  />
                </g>
              )}
              <StepLabel
                n={1}
                at={d.bounce}
                dy={-1.0}
                colour={STEP_COLOUR.serve}
                text={`${TARGET_LABEL[d.serve]} serve`}
              />
              <StepLabel
                n={2}
                at={{
                  x:
                    d.returnZone.c.x +
                    (d.returnZone.c.x < 0 ? -1 : 1) * (d.returnZone.rx + 1.3),
                  y: d.returnZone.c.y,
                }}
                dy={-0.2}
                colour={STEP_COLOUR.ret}
                text="Return"
                delay={0.9}
              />
              <StepLabel
                n={3}
                at={d.plusOne}
                dy={0.95}
                colour={STEP_COLOUR.plus}
                text="+1"
                delay={2.2}
              />
            </g>
            <Player at={d.server} letter="S" fill="#e2e8f0" />
            <Player at={d.returnerContact} letter="R" fill="#d9f99d" />
          </svg>
        </div>
        <ol
          className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-slate-300"
          aria-label="Legend"
        >
          <Legend colour={STEP_COLOUR.serve} text="1 Serve" />
          <Legend colour={STEP_COLOUR.ret} text="2 Expected return" dashed />
          <Legend colour={STEP_COLOUR.plus} text="3 Your +1" />
        </ol>
      </section>

      {/* Detail */}
      <aside
        className="flex min-h-0 min-w-0 flex-col gap-3 lg:overflow-y-auto"
        aria-live="polite"
      >
        <section className="flex flex-col gap-3 rounded-xl border border-lime-300/25 bg-lime-300/[0.04] p-4 text-sm text-slate-200">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-lime-200/90">
              Pattern · {court === "deuce" ? "Deuce" : "Ad"} court ·{" "}
              {hand === "right" ? "RH" : "LH"} opponent
            </div>
            <h2 className="mt-1 text-lg font-semibold text-white">{p.name}</h2>
            <p className="mt-0.5 text-sm text-slate-300">{p.summary}</p>
          </div>
          <Step
            n={1}
            colour={STEP_COLOUR.serve}
            title={`Serve: ${TARGET_LABEL[d.serve]}`}
          >
            {p.serveNote}
            {p.id === "kick-forehand" &&
              ` Here that’s the ${TARGET_LABEL[d.serve]}: the ${hand === "right" ? "right" : "left"}-hander’s backhand in the ${court} court.`}
          </Step>
          <Step n={2} colour={STEP_COLOUR.ret} title="Expected return">
            {p.returnTendency}
          </Step>
          <Step
            n={3}
            colour={STEP_COLOUR.plus}
            title={`+1: ${p.goals.map((g) => GOAL_LABEL[g]).join(" / ")}`}
          >
            {`${p.plusOne} In this view: the returner’s ${d.plusOneSide}.`}
          </Step>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
            <div className="rounded-lg border border-white/10 bg-black/20 p-3">
              <div className="text-xs font-semibold text-lime-200">
                Tactical tip
              </div>
              <p className="mt-0.5 text-sm leading-snug">{p.tip}</p>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/20 p-3">
              <div className="text-xs font-semibold text-rose-200">
                Common mistake
              </div>
              <p className="mt-0.5 text-sm leading-snug">{p.mistake}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
            Source:
            {p.sources.map((id) => (
              <a
                key={id}
                href={SOURCES[id].url}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full border border-sky-300/30 px-2 py-0.5 text-sky-300 hover:bg-sky-300/10"
              >
                {SOURCES[id].tag}
              </a>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-slate-300">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
            Why serve + 1
          </h2>
          <p className="mt-1.5 leading-snug">
            Most points at the top level end within the first four shots: 74% in
            the 2024 ATP Finals final, about 70% of Alcaraz’s points in his 2023
            Wimbledon run. The serve and the next ball decide a big share of
            them, so having a plan for both is worth more than a longer rally
            plan.
          </p>
        </section>

        <details className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-xs text-slate-300">
          <summary className="cursor-pointer text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
            Sources ({SOURCE_ORDER.length})
          </summary>
          <ul className="mt-2 flex flex-col gap-2">
            {SOURCE_ORDER.map((id) => (
              <li key={id}>
                <a
                  href={SOURCES[id].url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-sky-300 underline-offset-2 hover:underline"
                >
                  {SOURCES[id].label}
                </a>
                <div className="text-[11px] text-slate-400">
                  {SOURCES[id].supports}
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-slate-500">
            Return zones and +1 targets are drawn to show the idea, not measured
            from match data. Patterns are written for a right-handed server; a
            lefty mirrors the forehand and backhand notes.
          </p>
        </details>
      </aside>
      <p className="sr-only">{PATTERNS.length} patterns in the library.</p>
    </main>
  );
}

function ChipRow<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: readonly (readonly [T, string])[];
}) {
  return (
    <div>
      <div className="mb-1 text-[11px] text-slate-400">{label}</div>
      <div
        role="radiogroup"
        aria-label={label}
        className="flex flex-wrap gap-1.5"
      >
        {options.map(([id, text]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={id === value}
            onClick={() => onChange(id)}
            className={`rounded-full border px-2.5 py-1 text-xs font-medium ${id === value ? "border-lime-300 bg-lime-300 text-[var(--on-accent,#0b1411)]" : "border-white/15 text-slate-300 hover:bg-white/10"}`}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

function Tag({ children, tone }: { children: string; tone?: "goal" }) {
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-[10.5px] font-medium ${tone === "goal" ? "bg-lime-300/10 text-lime-200" : "bg-amber-300/10 text-amber-200"}`}
    >
      {children}
    </span>
  );
}

function Step({
  n,
  colour,
  title,
  children,
}: {
  n: number;
  colour: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="flex gap-2.5">
      <span
        className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold text-[#0b1411]"
        style={{ background: colour }}
      >
        {n}
      </span>
      <div>
        <div className="text-xs font-semibold text-white">{title}</div>
        <p className="mt-0.5 text-sm leading-snug text-slate-200">{children}</p>
      </div>
    </div>
  );
}

function Legend({
  colour,
  text,
  dashed,
}: {
  colour: string;
  text: string;
  dashed?: boolean;
}) {
  return (
    <li className="flex items-center gap-1.5">
      <span
        className="h-1 w-5 rounded-full"
        style={
          dashed
            ? {
                backgroundImage: `repeating-linear-gradient(90deg, ${colour} 0 5px, transparent 5px 8px)`,
              }
            : { background: colour }
        }
      />
      {text}
    </li>
  );
}

function Arrow({
  pts,
  colour,
  head,
  delay,
  dashed,
  wide,
}: {
  pts: Vec2[];
  colour: string;
  head: string;
  delay: number;
  dashed?: boolean;
  wide?: boolean;
}) {
  const d = pts
    .map(
      (p, i) => `${i ? "L" : "M"}${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`,
    )
    .join(" ");
  return (
    <path
      d={d}
      pathLength={1}
      fill="none"
      stroke={colour}
      strokeWidth={wide ? 4 : 3}
      strokeLinecap="round"
      strokeLinejoin="round"
      markerEnd={`url(#sp1-head-${head})`}
      className={dashed ? "sp1-fade" : "sp1-draw"}
      strokeDasharray={dashed ? "0.03 0.02" : undefined}
      style={{ animationDelay: `${delay}s` }}
    />
  );
}

function Player({
  at,
  letter,
  fill,
}: {
  at: Vec2;
  letter: string;
  fill: string;
}) {
  return (
    <g aria-hidden>
      <circle
        cx={sx(at.x)}
        cy={sy(at.y)}
        r={0.5 * S}
        fill={fill}
        stroke="#0f2a22"
        strokeWidth={2.5}
      />
      <text
        x={sx(at.x)}
        y={sy(at.y) + 4}
        textAnchor="middle"
        fontWeight={800}
        fill="#0f172a"
        style={{ fontSize: 11 }}
      >
        {letter}
      </text>
    </g>
  );
}

function StepLabel({
  n,
  at,
  dy,
  colour,
  text,
  delay = 0.3,
}: {
  n: number;
  at: Vec2;
  dy: number;
  colour: string;
  text: string;
  delay?: number;
}) {
  return (
    <g className="sp1-fade" style={{ animationDelay: `${delay}s` }}>
      <Label
        at={{ x: Math.max(X0 + 2.2, Math.min(X1 - 2.2, at.x)), y: at.y + dy }}
        colour={colour}
        text={`${n} ${text}`}
      />
    </g>
  );
}

function Label({
  at,
  colour,
  text,
}: {
  at: Vec2;
  colour: string;
  text: string;
}) {
  return (
    <text
      x={sx(at.x)}
      y={sy(at.y)}
      textAnchor="middle"
      fontWeight={700}
      fill={colour}
      paintOrder="stroke"
      stroke="#06110d"
      strokeWidth={4}
      strokeLinejoin="round"
      style={{ fontSize: 11.5 }}
    >
      {text}
    </text>
  );
}

function CourtLines() {
  const line = { stroke: "#eef3ef", strokeWidth: 2, fill: "none" } as const;
  return (
    <g pointerEvents="none">
      <rect
        x={sx(-HD)}
        y={sy(L)}
        width={2 * HD * S}
        height={2 * L * S}
        {...line}
      />
      <line x1={sx(-HW)} y1={sy(L)} x2={sx(-HW)} y2={sy(-L)} {...line} />
      <line x1={sx(HW)} y1={sy(L)} x2={sx(HW)} y2={sy(-L)} {...line} />
      <line x1={sx(-HW)} y1={sy(SL)} x2={sx(HW)} y2={sy(SL)} {...line} />
      <line x1={sx(-HW)} y1={sy(-SL)} x2={sx(HW)} y2={sy(-SL)} {...line} />
      <line x1={sx(0)} y1={sy(SL)} x2={sx(0)} y2={sy(-SL)} {...line} />
      <line x1={sx(0)} y1={sy(L)} x2={sx(0)} y2={sy(L - 0.2)} {...line} />
      <line x1={sx(0)} y1={sy(-L)} x2={sx(0)} y2={sy(-L + 0.2)} {...line} />
      <line
        x1={sx(-HD - 0.9)}
        y1={sy(0)}
        x2={sx(HD + 0.9)}
        y2={sy(0)}
        stroke="#f8fafc"
        strokeWidth={3.5}
      />
    </g>
  );
}
