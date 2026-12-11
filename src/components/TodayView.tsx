/** Today: the home tab. Your focus for the next hit, where to continue, last session's numbers and the practice plan. */
import { useMemo } from "react";
import type { AppView, TrainSkill } from "../appTypes";
import { categoryStats } from "../engine/drills/tracker";
import { practicePlan } from "../engine/practicePlan";
import { focusCues, sessionStats } from "../engine/rally/sessionLog";
import { useDrillLog } from "./drills/drillStore";
import { useSessionLog } from "./sessionStore";
import { Section } from "./ui";

export function TodayView({
  onView,
  onTrain,
  onHowTo,
  onLearn,
}: {
  onView: (v: AppView) => void;
  onTrain: (s: TrainSkill) => void;
  onHowTo: () => void;
  /** Open a Learn page: serve + 1, return positions, rally or attack, court sandbox. */
  onLearn: (to: "serve1" | "returns" | "decide" | "court") => void;
}) {
  const entries = useSessionLog();
  const drills = useDrillLog();
  const stats = sessionStats(entries);
  const cue = focusCues(entries)[0];
  const plan = useMemo(
    () =>
      practicePlan(entries, {
        positioning: categoryStats(drills, "positioning"),
        placement: categoryStats(drills, "placement"),
        selection: categoryStats(drills, "selection"),
      }),
    [entries, drills],
  );
  const placeAcc = accuracy(categoryStats(drills, "placement"));
  const posAcc = accuracy(categoryStats(drills, "positioning"));
  const fresh = !entries.length && !drills.length;

  const START: {
    label: string;
    blurb: string;
    go: () => void;
    primary?: boolean;
  }[] = [
    {
      label: "Train position & placement",
      blurb:
        "Move, tap a target, recover. Fast points with a grade on every ball.",
      go: () => onTrain("place"),
      primary: true,
    },
    {
      label: "Play a match",
      blurb:
        "Full points with the score: serve, return, shot and target choice.",
      go: () => onView("play"),
    },
    {
      label: "Patterns",
      blurb: "Crosscourt then line, deep then corner, corner to corner.",
      go: () => onTrain("patterns"),
    },
  ];
  // The tactics guides, in the order a point unfolds.
  const LEARN: { label: string; blurb: string; go: () => void }[] = [
    {
      label: "Serve + 1",
      blurb: "Serve, likely return, your first groundstroke.",
      go: () => onLearn("serve1"),
    },
    {
      label: "Return positions",
      blurb: "Where to stand against each server.",
      go: () => onLearn("returns"),
    },
    {
      label: "Rally or attack?",
      blurb: "When to stay in it and when to go for it.",
      go: () => onLearn("decide"),
    },
    {
      label: "Court sandbox",
      blurb: "Move the players, see every safe shot.",
      go: () => onLearn("court"),
    },
  ];

  return (
    <main className="mx-auto grid w-full max-w-5xl min-h-0 flex-1 grid-cols-1 content-start gap-4 overflow-y-auto p-3 sm:p-4 lg:grid-cols-2">
      <section className="rounded-xl border border-lime-300/25 bg-lime-300/[0.05] p-4 lg:col-span-2">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-lime-200/90">
          Focus for your next hit
        </h2>
        {cue ? (
          <p className="mt-1.5 text-lg font-semibold leading-snug text-white">
            {cue.cue}
          </p>
        ) : (
          <p className="mt-1.5 text-lg font-semibold leading-snug text-white">
            {fresh
              ? "Play a few points: your habits, a focus cue and a practice plan build up from them."
              : "No habit stands out yet. Keep playing points in Match."}
          </p>
        )}
        {fresh && (
          <button
            type="button"
            onClick={onHowTo}
            className="mt-2 text-sm font-medium text-lime-200 underline underline-offset-2"
          >
            How it works (30 s)
          </button>
        )}
      </section>

      <div className="flex flex-col gap-4">
        <Section title="Practise">
          <div className="flex flex-col gap-2">
            {START.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={s.go}
                className={`rounded-xl border p-3 text-left ${s.primary ? "border-lime-300/60 bg-lime-300/10 hover:bg-lime-300/15" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]"}`}
              >
                <div className="text-sm font-semibold text-white">
                  {s.label} ▸
                </div>
                <div className="mt-0.5 text-xs text-slate-400">{s.blurb}</div>
              </button>
            ))}
          </div>
        </Section>
        <Section title="Learn the tactics">
          <div className="grid grid-cols-2 gap-2">
            {LEARN.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={s.go}
                className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-left hover:bg-white/[0.06]"
              >
                <div className="text-sm font-semibold text-white">
                  {s.label} ▸
                </div>
                <div className="mt-0.5 text-xs leading-snug text-slate-400">
                  {s.blurb}
                </div>
              </button>
            ))}
          </div>
        </Section>
      </div>

      <div className="flex flex-col gap-4">
        <Section title="So far">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Tile
              label="Match points"
              value={stats.points ? `${stats.won}/${stats.points}` : "—"}
              sub="won / played"
            />
            <Tile
              label="Footwork"
              value={stats.footwork ?? "—"}
              sub="score /100"
            />
            <Tile label="Positioning" value={posAcc ?? "—"} sub="trainer %" />
            <Tile label="Placement" value={placeAcc ?? "—"} sub="trainer %" />
          </div>
        </Section>
        <Section
          title={`Practice plan · about ${plan.minutes} min`}
          aside={
            <button
              type="button"
              onClick={() => onView("log")}
              className="text-[11px] text-lime-200 hover:underline"
            >
              Full plan in Progress ▸
            </button>
          }
        >
          <ol className="flex flex-col gap-1.5">
            {plan.drills.slice(1, -1).map((d, i) => (
              <li key={d.id} className="rounded-lg bg-black/20 p-2.5 text-xs">
                <div className="font-semibold text-white">
                  {i + 1}. {d.name}{" "}
                  <span className="font-normal text-slate-500">
                    · {d.minutes} min
                  </span>
                </div>
                <div className="mt-0.5 text-slate-400">{d.why}</div>
              </li>
            ))}
          </ol>
          {plan.generic && (
            <p className="mt-1.5 text-[11px] text-slate-500">
              A general plan for now: it personalises once you've played some
              points and drills.
            </p>
          )}
        </Section>
      </div>
    </main>
  );
}

/** Average accuracy across categories with attempts, as a whole percentage. */
function accuracy(stats: ReturnType<typeof categoryStats>): number | null {
  const tried = stats.filter((s) => s.accuracy !== null);
  return tried.length
    ? Math.round(
        (100 * tried.reduce((a, s) => a + s.accuracy!, 0)) / tried.length,
      )
    : null;
}

function Tile({
  label,
  value,
  sub,
}: {
  label: string;
  value: string | number;
  sub: string;
}) {
  return (
    <div className="rounded-lg bg-black/20 p-2">
      <div className="text-[11px] text-slate-400">{label}</div>
      <div className="font-mono text-xl font-semibold text-white">{value}</div>
      <div className="text-[10.5px] text-slate-500">{sub}</div>
    </div>
  );
}
