/**
 * When to stay in the rally vs go for the winner: a court split into traffic-light zones with
 * clickable ball-position scenarios, a decision card for the picked scenario, and a four-light
 * check that works out the verdict from your own answers.
 *
 * Copy, rules and geometry live in engine/rallyDecision.ts.
 */
import { useState, type KeyboardEvent } from "react";
import { COURT } from "../engine/courtGeometry";
import {
  DIRECTION_RULES,
  LIGHT_ORDER,
  LIGHTS,
  SCENARIOS,
  SOURCES,
  VERDICT_ADVICE,
  VERDICT_LABEL,
  VERDICT_SHORT,
  VERDICT_ZONE,
  YELLOW_BACK,
  YELLOW_IN,
  ZONE_INFO,
  countLights,
  directionRule,
  missingTip,
  scenarioById,
  verdictFor,
  zoneAt,
  type Lights,
  type ScenarioId,
  type Verdict,
  type Zone,
} from "../engine/rallyDecision";

const S = 20;
const L = COURT.halfLength;
const HW = COURT.halfSinglesWidth;
const HD = COURT.halfDoublesWidth;
const SL = COURT.serviceLineDepth;
const X0 = -7.8;
const X1 = 7.8;
const Y_TOP = L + 1.8;
const Y_BOT = -(L + 4.2);
const W = (X1 - X0) * S;
const H = (Y_TOP - Y_BOT) * S;
const sx = (x: number) => (x - X0) * S;
const sy = (y: number) => (Y_TOP - y) * S;

export const ZONE_COLOUR: Record<
  Zone,
  { fill: string; solid: string; text: string }
> = {
  red: { fill: "rgba(220,60,61,0.42)", solid: "#dc3c3d", text: "#ffffff" },
  yellow: { fill: "rgba(251,179,21,0.5)", solid: "#fbb315", text: "#0b0b0b" },
  green: { fill: "rgba(10,172,35,0.32)", solid: "#0aac23", text: "#ffffff" },
};
const VERDICT_ICON: Record<Verdict, string> = {
  defend: "■",
  build: "▲",
  attack: "●",
};

export function RallyDecision() {
  const [picked, setPicked] = useState<ScenarioId>("neutral-cross");
  const [hover, setHover] = useState<ScenarioId | null>(null);
  const [lights, setLights] = useState<Lights>(
    scenarioById("neutral-cross").lights,
  );
  const s = scenarioById(hover ?? picked);
  const verdict = verdictFor(s.lights);
  const zone = zoneAt(s.ball);
  const rule = directionRule(s);
  const pick = (id: ScenarioId) => {
    setPicked(id);
    setLights(scenarioById(id).lights);
  };
  const keyPick = (id: ScenarioId) => (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      pick(id);
    }
  };
  const simVerdict = verdictFor(lights);
  const simCount = countLights(lights);
  const fromScenario = LIGHT_ORDER.every(
    (k) => lights[k] === scenarioById(picked).lights[k],
  );
  const tip = missingTip(lights);

  return (
    <main className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_420px] lg:overflow-hidden">
      {/* Court */}
      <section
        className="flex min-h-0 min-w-0 flex-col gap-3"
        aria-label="Court zones and scenarios"
      >
        <div>
          <div className="mb-1 text-[11px] text-slate-400">
            Pick where you’re hitting from
          </div>
          <div
            role="radiogroup"
            aria-label="Scenario"
            className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 lg:flex-wrap"
          >
            {SCENARIOS.map((x, i) => {
              const v = verdictFor(x.lights);
              return (
                <button
                  key={x.id}
                  type="button"
                  role="radio"
                  aria-checked={x.id === picked}
                  onClick={() => pick(x.id)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium ${x.id === picked ? "border-white/70 bg-white/10 text-white" : "border-white/15 text-slate-300 hover:bg-white/10"}`}
                >
                  <span
                    className="grid size-4 place-items-center rounded-full text-[10px] font-bold"
                    style={{
                      background: ZONE_COLOUR[VERDICT_ZONE[v]].solid,
                      color: ZONE_COLOUR[VERDICT_ZONE[v]].text,
                    }}
                  >
                    {i + 1}
                  </span>
                  {x.name}
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-auto max-h-[62svh] w-full max-w-[440px] select-none rounded-xl lg:h-full lg:max-h-[calc(100svh-230px)] lg:w-auto"
            role="group"
            aria-label={`Court with traffic-light zones. ${s.name}: ${ZONE_INFO[zone].name} zone, ${VERDICT_LABEL[verdict]}.`}
          >
            <defs>
              {(["red", "yellow", "green"] as Zone[]).map((z) => (
                <marker
                  key={z}
                  id={`rd-head-${z}`}
                  viewBox="0 0 10 10"
                  refX="7"
                  refY="5"
                  markerWidth="5"
                  markerHeight="5"
                  orient="auto"
                >
                  <path d="M0 0 L10 5 L0 10 z" fill={ZONE_COLOUR[z].solid} />
                </marker>
              ))}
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
            {/* Zones on your side */}
            <rect
              x={0}
              y={sy(-(L + YELLOW_BACK))}
              width={W}
              height={(Y_BOT * -1 - (L + YELLOW_BACK)) * S}
              fill={ZONE_COLOUR.red.fill}
            />
            <rect
              x={0}
              y={sy(0)}
              width={sx(-HD)}
              height={sy(-(L + YELLOW_BACK)) - sy(0)}
              fill={ZONE_COLOUR.red.fill}
            />
            <rect
              x={sx(HD)}
              y={sy(0)}
              width={W - sx(HD)}
              height={sy(-(L + YELLOW_BACK)) - sy(0)}
              fill={ZONE_COLOUR.red.fill}
            />
            <rect
              x={sx(-HD)}
              y={sy(-(L - YELLOW_IN))}
              width={2 * HD * S}
              height={(YELLOW_BACK + YELLOW_IN) * S}
              fill={ZONE_COLOUR.yellow.fill}
            />
            <rect
              x={sx(-HD)}
              y={sy(0)}
              width={2 * HD * S}
              height={(L - YELLOW_IN) * S}
              fill={ZONE_COLOUR.green.fill}
            />
            <CourtLines />
            <ZoneTag y={-SL} zone="green" text="ATTACK" />
            <ZoneTag y={-(L + 0.2)} zone="yellow" text="BUILD" />
            <ZoneTag y={-(L + 1.25)} zone="red" text="DEFEND" />
            <text
              x={sx(0)}
              y={sy(-(L + 3.75))}
              textAnchor="middle"
              style={{ fill: "var(--court-label, #cbd5e1)", fontSize: 11 }}
            >
              Your side · red also = outside the doubles alley
            </text>
            <text
              x={sx(0)}
              y={sy(L + 1.25)}
              textAnchor="middle"
              style={{ fill: "var(--court-label, #cbd5e1)", fontSize: 11 }}
            >
              Opponent
            </text>

            {/* Picked scenario: shot, opponent */}
            <g key={s.id} pointerEvents="none">
              <path
                d={`M${sx(s.ball.x)} ${sy(s.ball.y)} L${sx(s.target.x)} ${sy(s.target.y)}`}
                pathLength={1}
                stroke={ZONE_COLOUR[VERDICT_ZONE[verdict]].solid}
                strokeWidth={4}
                strokeLinecap="round"
                fill="none"
                markerEnd={`url(#rd-head-${VERDICT_ZONE[verdict]})`}
                className="sp1-draw"
              />
              <circle
                cx={sx(s.target.x)}
                cy={sy(s.target.y)}
                r={0.6 * S}
                fill="none"
                stroke={ZONE_COLOUR[VERDICT_ZONE[verdict]].solid}
                strokeWidth={2}
                strokeDasharray="4 3"
                className="sp1-fade"
                style={{ animationDelay: "0.5s" }}
              />
              <circle
                cx={sx(s.opponent.x)}
                cy={sy(s.opponent.y)}
                r={0.5 * S}
                fill="#e2e8f0"
                stroke="#0f2a22"
                strokeWidth={2.5}
              />
              <text
                x={sx(s.opponent.x)}
                y={sy(s.opponent.y) + 4}
                textAnchor="middle"
                fontWeight={800}
                fill="#0f172a"
                style={{ fontSize: 11 }}
              >
                O
              </text>
            </g>

            {/* Scenario spots */}
            {SCENARIOS.map((x, i) => {
              const on = x.id === s.id;
              const v = verdictFor(x.lights);
              const c = ZONE_COLOUR[VERDICT_ZONE[v]];
              return (
                <g
                  key={x.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${i + 1}. ${x.name}: ${VERDICT_SHORT[v]}`}
                  aria-pressed={x.id === picked}
                  onClick={() => pick(x.id)}
                  onKeyDown={keyPick(x.id)}
                  onMouseEnter={() => setHover(x.id)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(x.id)}
                  onBlur={() => setHover(null)}
                  className="cursor-pointer outline-none [&:focus-visible>circle:last-of-type]:stroke-sky-300"
                >
                  <circle
                    cx={sx(x.ball.x)}
                    cy={sy(x.ball.y)}
                    r={0.95 * S}
                    fill="transparent"
                  />
                  <circle
                    cx={sx(x.ball.x)}
                    cy={sy(x.ball.y)}
                    r={(on ? 0.6 : 0.45) * S}
                    fill={on ? c.solid : "rgba(226,232,240,0.9)"}
                    stroke={on ? "#ffffff" : "#334155"}
                    strokeWidth={on ? 3 : 2}
                  />
                  <text
                    x={sx(x.ball.x)}
                    y={sy(x.ball.y) + 4}
                    textAnchor="middle"
                    fontWeight={800}
                    fill={on ? c.text : "#0f172a"}
                    style={{ fontSize: 11 }}
                    pointerEvents="none"
                  >
                    {i + 1}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
        <ul
          className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-slate-300"
          aria-label="Legend"
        >
          {(["red", "yellow", "green"] as Zone[]).map((z) => (
            <li key={z} className="flex items-center gap-1.5">
              <span
                className="size-3 rounded-sm"
                style={{ background: ZONE_COLOUR[z].solid }}
              />
              {ZONE_INFO[z].name}
            </li>
          ))}
          <li className="flex items-center gap-1.5">
            <span className="grid size-4 place-items-center rounded-full bg-slate-200 text-[9px] font-bold text-slate-900">
              O
            </span>
            Opponent
          </li>
        </ul>
      </section>

      {/* Decision panel */}
      <aside
        className="flex min-h-0 min-w-0 flex-col gap-3 lg:overflow-y-auto"
        aria-live="polite"
      >
        <section className="flex flex-col gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-slate-200">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
              {hover && hover !== picked ? "Preview" : "Scenario"} ·{" "}
              {ZONE_INFO[zone].name} zone
            </div>
            <h2 className="mt-1 text-lg font-semibold text-white">{s.name}</h2>
          </div>
          <VerdictBadge verdict={verdict} count={countLights(s.lights)} />
          <Block title="Why" tone="text-white">
            {s.why}
          </Block>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
            <div className="rounded-lg border border-white/10 bg-black/20 p-3">
              <div className="text-xs font-semibold text-lime-200">Target</div>
              <p className="mt-0.5 text-sm leading-snug">{s.aim}</p>
              <div className="mt-2 text-xs font-semibold text-lime-200">
                Spin & height
              </div>
              <p className="mt-0.5 text-sm leading-snug">{s.spin}</p>
            </div>
            <div className="rounded-lg border border-rose-300/25 bg-rose-300/[0.05] p-3">
              <div className="text-xs font-semibold text-rose-200">
                The trap
              </div>
              <p className="mt-0.5 text-sm leading-snug">{s.trap}</p>
            </div>
          </div>
          <ul
            className="flex flex-wrap gap-1.5 text-[11px]"
            aria-label="Green lights for this scenario"
          >
            {LIGHT_ORDER.map((k) => (
              <li
                key={k}
                className={`rounded-full border px-2 py-0.5 ${s.lights[k] ? "border-emerald-400/50 text-emerald-200" : "border-white/15 text-slate-400 line-through decoration-slate-500"}`}
              >
                {s.lights[k] ? "✓" : "✗"} {LIGHTS[k].label}
              </li>
            ))}
          </ul>
        </section>

        {/* Four-light check */}
        <section
          className="rounded-xl border border-lime-300/25 bg-lime-300/[0.04] p-4"
          aria-labelledby="rd-check"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h2
              id="rd-check"
              className="text-[11px] font-semibold uppercase tracking-[0.12em] text-lime-200/90"
            >
              Should you pull the trigger?
            </h2>
            <span className="text-[11px] text-slate-400">
              {fromScenario
                ? `Loaded from “${scenarioById(picked).name}”`
                : "Your own check"}
            </span>
          </div>
          <ul className="mt-2.5 flex flex-col gap-2">
            {LIGHT_ORDER.map((k, i) => (
              <li key={k}>
                <button
                  type="button"
                  role="switch"
                  aria-checked={lights[k]}
                  onClick={() => setLights((l) => ({ ...l, [k]: !l[k] }))}
                  className={`flex w-full items-center gap-3 rounded-lg border p-2.5 text-left ${lights[k] ? "border-emerald-400/50 bg-emerald-400/10" : "border-white/10 bg-black/20 hover:bg-white/5"}`}
                >
                  <span
                    className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${lights[k] ? "bg-[#0aac23] text-white" : "bg-white/10 text-slate-400"}`}
                    aria-hidden
                  >
                    {lights[k] ? "✓" : i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-white">
                      {LIGHTS[k].label}
                    </span>
                    <span className="block text-xs leading-snug text-slate-400">
                      {LIGHTS[k].question}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 text-right text-[11px] font-medium ${lights[k] ? "text-emerald-200" : "text-slate-400"}`}
                  >
                    {lights[k] ? LIGHTS[k].on : LIGHTS[k].off}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-3">
            <VerdictBadge verdict={simVerdict} count={simCount} />
            <p className="mt-2 text-sm leading-snug text-slate-200">
              {VERDICT_ADVICE[simVerdict]}
            </p>
            {tip && (
              <p className="mt-1.5 text-xs leading-snug text-slate-400">
                {tip}
              </p>
            )}
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            Rule of thumb: 0–1 lights stay in the rally · 2 build pressure · 3–4
            pull the trigger.
          </p>
        </section>

        {/* Directionals */}
        <section className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
            When to change direction
          </h2>
          <ul className="mt-2 flex flex-col gap-2">
            {DIRECTION_RULES.map((r) => (
              <li
                key={r.id}
                className={`rounded-lg border p-3 ${r.id === rule ? "border-lime-300/50 bg-lime-300/[0.06]" : "border-white/10"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white">
                    {r.title}
                  </span>
                  {r.id === rule && (
                    <span className="shrink-0 rounded-full bg-lime-300 px-2 py-0.5 text-[10px] font-semibold text-[var(--on-accent,#0b1411)]">
                      This ball
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-300">{r.when}</p>
                <p className="mt-1 text-[11px] text-slate-400">{r.why}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* Zones */}
        <section className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
            The 3 zones
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Most trouble comes from hitting a green-zone shot from the red zone.
          </p>
          <ul className="mt-2 flex flex-col gap-2">
            {(["red", "yellow", "green"] as Zone[]).map((z) => (
              <li
                key={z}
                className={`rounded-lg border-l-4 bg-black/20 p-3 text-xs ${z === zone ? "ring-1 ring-white/30" : ""}`}
                style={{ borderLeftColor: ZONE_COLOUR[z].solid }}
              >
                <div className="text-sm font-semibold text-white">
                  {ZONE_INFO[z].name}
                </div>
                <p className="mt-0.5 text-slate-300">
                  <b className="text-slate-200">Where:</b> {ZONE_INFO[z].where}
                </p>
                <p className="mt-0.5 text-slate-300">
                  <b className="text-slate-200">Goal:</b> {ZONE_INFO[z].goal}
                </p>
                <p className="mt-0.5 text-slate-300">
                  <b className="text-slate-200">Shots:</b> {ZONE_INFO[z].shots}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <details className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-xs text-slate-300">
          <summary className="cursor-pointer text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
            Sources ({SOURCES.length})
          </summary>
          <ul className="mt-2 flex flex-col gap-2">
            {SOURCES.map((x) => (
              <li key={x.url}>
                <a
                  href={x.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-sky-300 underline-offset-2 hover:underline"
                >
                  {x.label}
                </a>
                <div className="text-[11px] text-slate-400">{x.supports}</div>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-slate-500">
            The 4-light rule of thumb and the zone depths are a coaching
            simplification built on these sources, not a measured model. The
            cross-court vs down-the-line rules follow the idea of Paul Wardlaw’s
            directionals.
          </p>
        </details>
      </aside>
    </main>
  );
}

function VerdictBadge({ verdict, count }: { verdict: Verdict; count: number }) {
  const c = ZONE_COLOUR[VERDICT_ZONE[verdict]];
  return (
    <div
      className="flex items-center justify-between gap-2 rounded-lg px-3 py-2"
      style={{ background: c.solid, color: c.text }}
    >
      <span className="text-sm font-bold tracking-wide">
        <span aria-hidden>{VERDICT_ICON[verdict]} </span>
        {VERDICT_LABEL[verdict]}
      </span>
      <span
        className="shrink-0 text-xs font-semibold"
        aria-label={`${count} of 4 green lights`}
      >
        {count}/4 lights
      </span>
    </div>
  );
}

function Block({
  title,
  tone,
  children,
}: {
  title: string;
  tone: string;
  children: string;
}) {
  return (
    <div>
      <div className={`text-xs font-semibold ${tone}`}>{title}</div>
      <p className="mt-0.5 text-sm leading-snug text-slate-200">{children}</p>
    </div>
  );
}

function ZoneTag({ y, zone, text }: { y: number; zone: Zone; text: string }) {
  return (
    <text
      x={sx(-HD - 0.15)}
      y={sy(y) + 4}
      textAnchor="end"
      fontWeight={800}
      fill={ZONE_COLOUR[zone].solid}
      paintOrder="stroke"
      stroke="#06110d"
      strokeWidth={4}
      strokeLinejoin="round"
      style={{ fontSize: 10.5 }}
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
